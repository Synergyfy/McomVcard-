import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, QueryFailedError, Repository } from 'typeorm'
import { randomUUID } from 'crypto'
import { Wallet } from './entities/wallet.entity'
import { WalletTransaction } from './entities/wallet-transaction.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { CreateWalletTransactionDto } from './dto/create-wallet-transaction.dto'
import { WalletTransferDto } from './dto/wallet-transfer.dto'
import { AllocateToChildDto } from './dto/allocate-to-child.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { WalletResponseDto, WalletTransactionResponseDto } from './dto/wallet-response.dto'
import { McomWalletError, McomWalletService } from '../mcom/mcom-wallet.service'
import { UsersService } from '../users/users.service'
import { ConfigService } from '@nestjs/config'

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(Wallet) private walletsRepo: Repository<Wallet>,
    @InjectRepository(WalletTransaction) private walletTransactionsRepo: Repository<WalletTransaction>,
    @InjectRepository(ChildCard) private childCardsRepo: Repository<ChildCard>,
    private readonly dataSource: DataSource,
    private readonly mcomWallet: McomWalletService,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Centralized mode is on when the MCOM wallet integration is enabled AND
   * credentials are configured. Off → the legacy local Postgres wallet is used.
   */
  private get centralEnabled(): boolean {
    return this.mcomWallet.enabled
  }

  /**
   * Central Hub wallet page. Prefer the explicit top-up URL, then derive it
   * from the membership URL, and only fall back to the API host for local
   * development.
   */
  private get walletTopUpUrl(): string {
    const configured = this.config.get<string>('mcom.walletTopUpUrl')
    if (configured) return configured

    const membership = this.config.get<string>('MCOM_MEMBERSHIP_URL') || ''
    const derived = membership.replace(/\/dashboard\/memberships\/?$/, '/dashboard/wallet')
    if (derived && derived !== membership) return derived

    const solutions = (this.config.get<string>('MCOM_SOLUTIONS_URL') || 'http://localhost:3010').replace(/\/+$/, '')
    return `${solutions}/dashboard/wallet`
  }

  /** True when balances/writes live on the centralized MCOM Wallet. */
  get usesCentralWallet(): boolean {
    return this.centralEnabled
  }

  /**
   * Map the local user to their MCOM Solutions user id — that id is the wallet
   * owner on Central. Wallets are auto-created there; this app never creates one.
   */
  private async resolveCentralUserId(userId: string): Promise<string> {
    const dbUser = await this.usersService.findById(userId)
    if (!dbUser?.mcomUserId) {
      throw new BadRequestException('Account is not linked to MCOM Solutions — no centralized wallet')
    }
    return dbUser.mcomUserId
  }

  /**
   * Convert a partner {@link McomWalletError} into the appropriate HTTP error.
   * INSUFFICIENT_BALANCE → 402 top-up prompt (Partner Integration Guide §7).
   */
  private rethrowCentralError(err: McomWalletError): never {
    if (err.code === 'INSUFFICIENT_BALANCE' && err.httpStatus === 422) {
      throw new HttpException(
        {
          error: 'WALLET_INSUFFICIENT_FUNDS',
          message: 'Top up your MCOM Wallet to continue.',
          topUpUrl: this.walletTopUpUrl,
        },
        402,
      )
    }

    if (err.httpStatus === 401) throw new BadRequestException(`MCOM wallet rejected the request: ${err.message}`)
    if (err.httpStatus === 403) throw new BadRequestException(`MCOM wallet unavailable (${err.code}): ${err.message}`)
    if (err.httpStatus === 404) throw new NotFoundException(`MCOM wallet not found (${err.code})`)
    if (err.httpStatus >= 500) throw new ServiceUnavailableException(`MCOM wallet error (${err.code}): ${err.message}`)

    throw new HttpException({ error: err.code || 'WALLET_ERROR', message: err.message }, err.httpStatus || 400)
  }

  // ── centralized helpers used by other modules ─────────────────────────────

  /** The local VCard card balance (never the centralized wallet balance). */
  async getCardBalance(userId: string): Promise<{ balance: number; currency: string }> {
    const wallet = await this.walletsRepo.findOne({ where: { userId } })
    return { balance: wallet?.balance ?? 0, currency: wallet?.currency ?? 'GBP' }
  }

  /**
   * Mirror a successful centralized wallet debit onto the local card ledger.
   * Idempotent when an `idempotencyKey` is supplied.
   */
  async creditCardBalance(
    userId: string,
    amount: number,
    opts: { description?: string; reference?: string; idempotencyKey?: string } = {},
  ): Promise<{ balance: number; currency: string }> {
    if (opts.idempotencyKey) {
      const existing = await this.walletTransactionsRepo.findOne({
        where: { idempotencyKey: opts.idempotencyKey },
      })
      if (existing) {
        const wallet = await this.walletsRepo.findOne({ where: { userId } })
        return { balance: wallet?.balance ?? existing.balanceAfter, currency: wallet?.currency ?? 'GBP' }
      }
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        let wallet = await manager.findOne(Wallet, {
          where: { userId },
          lock: { mode: 'pessimistic_write' },
        })
        if (!wallet) {
          wallet = await manager.save(
            manager.create(Wallet, { userId, balance: 0, currency: 'GBP', status: 'active' }),
          )
        }

        if (opts.idempotencyKey) {
          const existingInTx = await manager.findOne(WalletTransaction, {
            where: { idempotencyKey: opts.idempotencyKey },
          })
          if (existingInTx) {
            return { balance: wallet.balance ?? existingInTx.balanceAfter, currency: wallet.currency }
          }
        }

        const balanceAfter = Number((wallet.balance + amount).toFixed(2))

        await manager.save(
          this.walletTransactionsRepo.create({
            walletId: wallet.id,
            type: 'CREDIT',
            amount,
            balanceAfter,
            description: opts.description ?? 'Card funded from MCOM Wallet',
            idempotencyKey: opts.idempotencyKey ?? null,
          }),
        )
        await manager.update(Wallet, { id: wallet.id }, { balance: balanceAfter })

        return { balance: balanceAfter, currency: wallet.currency }
      })
    } catch (err) {
      // A concurrent retry won the unique idempotency index — return its result
      // instead of surfacing a 500 (and never refund a completed top-up).
      if (opts.idempotencyKey && this.isUniqueViolation(err)) {
        const existing = await this.walletTransactionsRepo.findOne({
          where: { idempotencyKey: opts.idempotencyKey },
        })
        if (existing) {
          const wallet = await this.walletsRepo.findOne({ where: { userId } })
          return { balance: wallet?.balance ?? existing.balanceAfter, currency: wallet?.currency ?? 'GBP' }
        }
      }
      throw err
    }
  }

  private isUniqueViolation(err: unknown): boolean {
    return err instanceof QueryFailedError && (err as any)?.driverError?.code === '23505'
  }

  /** Debit the centralized wallet. Only valid when {@link usesCentralWallet}. */
  async debitMcomWallet(
    userId: string,
    amount: number,
    opts: { category: 'SUBSCRIPTION' | 'PURCHASE' | 'SERVICE_FEE'; description?: string; reference?: string; metadata?: Record<string, unknown> },
    idempotencyKey: string,
  ): Promise<{ balance: number; transactionId: string }> {
    const mcomUserId = await this.resolveCentralUserId(userId)
    try {
      const receipt = await this.mcomWallet.debit(mcomUserId, amount, opts, idempotencyKey)
      return { balance: receipt.balanceAfter, transactionId: receipt.transactionId }
    } catch (err) {
      this.rethrowCentralError(err as McomWalletError)
    }
  }

  /** Credit the centralized wallet (reward/refund/cashback). */
  async creditMcomWallet(
    userId: string,
    amount: number,
    opts: { category: 'REWARD' | 'REFUND' | 'ADMIN_CREDIT' | 'TRANSFER_IN'; description?: string; reference?: string; metadata?: Record<string, unknown> },
    idempotencyKey: string,
  ): Promise<{ balance: number; transactionId: string }> {
    const mcomUserId = await this.resolveCentralUserId(userId)
    try {
      const receipt = await this.mcomWallet.credit(mcomUserId, amount, opts, idempotencyKey)
      return { balance: receipt.balanceAfter, transactionId: receipt.transactionId }
    } catch (err) {
      this.rethrowCentralError(err as McomWalletError)
    }
  }

  // ── read / wallet ──────────────────────────────────────────────────────────

  async getMyWallet(userId: string) {    if (this.centralEnabled) {
      let mcomUserId: string
      try {
        mcomUserId = await this.resolveCentralUserId(userId)
      } catch (err) {
        // Local accounts legitimately have no Central wallet. Dashboards get a
        // zero balance with status "unlinked" instead of a 400 on page load.
        if (err instanceof BadRequestException) {
          return ApiResponse.success(WalletResponseDto.fromUnlinked(userId), 'Wallet not linked', 200)
        }
        throw err
      }
      try {
        const balance = await this.mcomWallet.getBalance(mcomUserId)
        return ApiResponse.success(WalletResponseDto.fromCentral(userId, balance), 'Wallet retrieved', 200)
      } catch (err) {
        this.rethrowCentralError(err as McomWalletError)
      }
    }

    const wallet = await this.walletsRepo.findOne({ where: { userId } })

    if (!wallet) throw new NotFoundException('Wallet not found. Create one first.')

    return ApiResponse.success(WalletResponseDto.fromEntity(wallet), 'Wallet retrieved', 200)
  }

  /**
   * In centralized mode wallets are auto-created on MCOM Solutions at user
   * registration — this simply echoes the current balance.
   */
  async createWallet(userId: string) {
    if (this.centralEnabled) {
      return this.getMyWallet(userId)
    }

    const existing = await this.walletsRepo.findOne({ where: { userId } })

    if (existing) return ApiResponse.success(WalletResponseDto.fromEntity(existing), 'Wallet already exists', 200)

    const saved = await this.walletsRepo.save(
      this.walletsRepo.create({ userId, balance: 0, currency: 'GBP', status: 'active' }),
    )

    return ApiResponse.success(WalletResponseDto.fromEntity(saved), 'Wallet created', 201)
  }

  // ── transactions ───────────────────────────────────────────────────────────

  async listMyTransactions(userId: string) {
    if (this.centralEnabled) {
      let mcomUserId: string
      try {
        mcomUserId = await this.resolveCentralUserId(userId)
      } catch (err) {
        if (err instanceof BadRequestException) {
          return ApiResponse.success([], 'Wallet transactions retrieved', 200)
        }
        throw err
      }
      try {
        const page = await this.mcomWallet.getTransactions(mcomUserId)
        const transactions = page.data.map(WalletTransactionResponseDto.fromCentral)
        return ApiResponse.success(transactions, 'Wallet transactions retrieved', 200)
      } catch (err) {
        this.rethrowCentralError(err as McomWalletError)
      }
    }

    const wallet = await this.getOwnedWallet(userId)

    const transactions = await this.walletTransactionsRepo.find({
      where: { walletId: wallet.id },
      order: { createdAt: 'DESC' },
    })

    return ApiResponse.success(transactions.map(WalletTransactionResponseDto.fromEntity), 'Wallet transactions retrieved', 200)
  }

  async getMyTransaction(userId: string, transactionId: string) {
    if (this.centralEnabled) {
      // Require a linked account; the partner read is platform-scoped.
      await this.resolveCentralUserId(userId)
      try {
        const transaction = await this.mcomWallet.getTransaction(transactionId)
        return ApiResponse.success(WalletTransactionResponseDto.fromCentral(transaction), 'Wallet transaction retrieved', 200)
      } catch (err) {
        this.rethrowCentralError(err as McomWalletError)
      }
    }

    const wallet = await this.getOwnedWallet(userId)

    const transaction = await this.walletTransactionsRepo.findOne({
      where: { id: transactionId, walletId: wallet.id },
    })

    if (!transaction) throw new NotFoundException('Wallet transaction not found')

    return ApiResponse.success(WalletTransactionResponseDto.fromEntity(transaction), 'Wallet transaction retrieved', 200)
  }

  /**
   * Create a wallet transaction. In centralized mode this proxies to the MCOM
   * partner credit/debit endpoints with a deterministic idempotency key so a
   * retry can never double-charge.
   */
  async createTransaction(userId: string, dto: CreateWalletTransactionDto) {
    if (this.centralEnabled) {
      // Top-ups are performed on Central Hub; this app must never mint credits.
      if (dto.type === 'CREDIT') {
        throw new HttpException(
          {
            error: 'WALLET_TOPUP_REQUIRED',
            message: 'Top up your MCOM Wallet on Central Hub Solution.',
            topUpUrl: this.walletTopUpUrl,
          },
          400,
        )
      }

      if (!dto.idempotencyKey) {
        throw new BadRequestException('X-Idempotency-Key is required for centralized wallet debits')
      }

      const mcomUserId = await this.resolveCentralUserId(userId)
      const idempotencyKey = this.mcomWallet.idempotencyKey('wallet-debit', userId, dto.idempotencyKey)

      try {
        const receipt = await this.mcomWallet.debit(
          mcomUserId,
          dto.amount,
          { category: 'PURCHASE', description: dto.description ?? 'Wallet debit' },
          idempotencyKey,
        )

        return ApiResponse.success(
          {
            id: receipt.transactionId,
            wallet_id: null,
            type: receipt.type,
            amount: receipt.amount,
            balance_before: receipt.balanceBefore,
            balance_after: receipt.balanceAfter,
            currency: receipt.currency,
            reference: receipt.reference ?? null,
            idempotencyKey: receipt.idempotencyKey ?? idempotencyKey,
            description: dto.description ?? null,
            created_at: receipt.processedAt,
          },
          'Wallet transaction recorded',
          201,
        )
      } catch (err) {
        this.rethrowCentralError(err as McomWalletError)
      }
    }

    const localIdemKey = dto.idempotencyKey ? `local-tx:${userId}:${dto.idempotencyKey}` : null
    if (localIdemKey) {
      const existing = await this.walletTransactionsRepo.findOne({
        where: { idempotencyKey: localIdemKey },
      })
      if (existing) {
        return ApiResponse.success(WalletTransactionResponseDto.fromEntity(existing), 'Wallet transaction recorded', 200)
      }
    }

    const sign = dto.type === 'CREDIT' ? 1 : -1

    // The transaction table is the ledger — lock row, compute balance and write ledger atomically.
    try {
      const outcome = await this.dataSource.transaction(async (manager) => {
        const wallet = await manager.findOne(Wallet, {
          where: { userId },
          lock: { mode: 'pessimistic_write' },
        })
        if (!wallet) throw new NotFoundException('Wallet not found. Create one first.')
        if (wallet.status !== 'active') throw new BadRequestException('Wallet is not active')

        if (localIdemKey) {
          const existingInTx = await manager.findOne(WalletTransaction, {
            where: { idempotencyKey: localIdemKey },
          })
          if (existingInTx) {
            return { transaction: existingInTx, reused: true }
          }
        }

        const balanceAfter = Number((wallet.balance + sign * dto.amount).toFixed(2))
        if (balanceAfter < 0) throw new BadRequestException('Insufficient wallet balance for this debit')

        const transaction = await manager.save(
          this.walletTransactionsRepo.create({
            walletId: wallet.id,
            type: dto.type,
            amount: dto.amount,
            balanceAfter,
            description: dto.description ?? null,
            idempotencyKey: localIdemKey,
          }),
        )

        await manager.update(Wallet, { id: wallet.id }, { balance: balanceAfter })

        return { transaction, reused: false }
      })

      return ApiResponse.success(
        WalletTransactionResponseDto.fromEntity(outcome.transaction),
        'Wallet transaction recorded',
        outcome.reused ? 200 : 201,
      )
    } catch (err) {
      if (localIdemKey && this.isUniqueViolation(err)) {
        const existing = await this.walletTransactionsRepo.findOne({
          where: { idempotencyKey: localIdemKey },
        })
        if (existing) {
          return ApiResponse.success(WalletTransactionResponseDto.fromEntity(existing), 'Wallet transaction recorded', 200)
        }
      }
      throw err
    }
  }

  async transfer(userId: string, dto: WalletTransferDto) {
    if (userId === dto.recipient_id) {
      throw new BadRequestException('Cannot transfer funds to yourself')
    }

    const recipientUser = await this.usersService.findById(dto.recipient_id)
    if (!recipientUser) {
      throw new NotFoundException('Recipient user not found')
    }

    if (this.centralEnabled) {
      const eventKey = dto.idempotencyKey || randomUUID()
      const senderMcomId = await this.resolveCentralUserId(userId)
      const recipientMcomId = await this.resolveCentralUserId(dto.recipient_id)
      const description = dto.description ?? `Transfer to ${dto.recipient_id}`
      const reference = `vcards:transfer:${eventKey}`.slice(0, 255)

      const debitKey = this.mcomWallet.idempotencyKey('transfer-debit', userId, eventKey)
      const creditKey = this.mcomWallet.idempotencyKey('transfer-credit', userId, eventKey)

      let debit
      try {
        debit = await this.mcomWallet.debit(
          senderMcomId,
          dto.amount,
          { category: 'PURCHASE', description, reference, metadata: { recipientUserId: dto.recipient_id } },
          debitKey,
        )
      } catch (err) {
        this.rethrowCentralError(err as McomWalletError)
      }

      try {
        await this.mcomWallet.credit(
          recipientMcomId,
          dto.amount,
          { category: 'TRANSFER_IN', description: `Transfer from ${userId}`, reference, metadata: { senderUserId: userId } },
          creditKey,
        )
      } catch (err) {
        // The sender was debited but the recipient credit failed — return the funds.
        await this.mcomWallet
          .credit(
            senderMcomId,
            dto.amount,
            { category: 'REFUND', description: `Refund — failed transfer ${reference}`, reference },
            this.mcomWallet.idempotencyKey('transfer-refund', userId, eventKey),
          )
          .catch(() => undefined)
        this.rethrowCentralError(err as McomWalletError)
      }

      return ApiResponse.success({ balance: debit.balanceAfter }, 'Transfer completed successfully', 200)
    }

    const debitIdempotencyKey = dto.idempotencyKey ? `local-transfer-debit:${userId}:${dto.idempotencyKey}` : null
    const creditIdempotencyKey = dto.idempotencyKey ? `local-transfer-credit:${userId}:${dto.idempotencyKey}` : null
    if (debitIdempotencyKey) {
      const existing = await this.walletTransactionsRepo.findOne({ where: { idempotencyKey: debitIdempotencyKey } })
      if (existing) {
        return ApiResponse.success({ balance: existing.balanceAfter }, 'Transfer completed successfully', 200)
      }
    }

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        if (debitIdempotencyKey) {
          const existingInTx = await manager.findOne(WalletTransaction, {
            where: { idempotencyKey: debitIdempotencyKey },
          })
          if (existingInTx) {
            return { senderBalanceAfter: existingInTx.balanceAfter }
          }
        }

        // Ensure recipient wallet exists before deterministic row-lock ordering.
        let recipientWallet = await manager.findOne(Wallet, { where: { userId: dto.recipient_id } })
        if (!recipientWallet) {
          recipientWallet = await manager.save(
            this.walletsRepo.create({ userId: dto.recipient_id, balance: 0, currency: 'GBP', status: 'active' }),
          )
        }

        const senderLookup = await manager.findOne(Wallet, { where: { userId } })
        if (!senderLookup) throw new NotFoundException('Wallet not found. Create one first.')

        // Acquire pessimistic locks in deterministic ID order to avoid deadlocks.
        const orderedIds = [senderLookup.id, recipientWallet.id].sort()
        const lockedWallets = await Promise.all(
          orderedIds.map((id) => manager.findOne(Wallet, { where: { id }, lock: { mode: 'pessimistic_write' } })),
        )
        const senderWallet = lockedWallets.find((w) => w?.id === senderLookup.id)
        const lockedRecipient = lockedWallets.find((w) => w?.id === recipientWallet!.id)

        if (!senderWallet || !lockedRecipient) throw new NotFoundException('Wallet not found')

        if (debitIdempotencyKey) {
          const existingAfterLock = await manager.findOne(WalletTransaction, {
            where: { idempotencyKey: debitIdempotencyKey },
          })
          if (existingAfterLock) {
            return { senderBalanceAfter: existingAfterLock.balanceAfter }
          }
        }

        if (senderWallet.status !== 'active') throw new BadRequestException('Sender wallet is not active')
        if (senderWallet.balance < dto.amount) {
          throw new BadRequestException('Insufficient wallet balance for this transfer')
        }

        const senderBalanceAfter = Number((senderWallet.balance - dto.amount).toFixed(2))
        const recipientBalanceAfter = Number((lockedRecipient.balance + dto.amount).toFixed(2))

        const debitTransaction = await manager.save(
          this.walletTransactionsRepo.create({
            walletId: senderWallet.id,
            type: 'DEBIT',
            amount: dto.amount,
            balanceAfter: senderBalanceAfter,
            description: dto.description ?? `Transfer to ${dto.recipient_id}`,
            idempotencyKey: debitIdempotencyKey,
          }),
        )

        await manager.update(Wallet, { id: senderWallet.id }, { balance: senderBalanceAfter })

        const creditTransaction = await manager.save(
          this.walletTransactionsRepo.create({
            walletId: lockedRecipient.id,
            type: 'CREDIT',
            amount: dto.amount,
            balanceAfter: recipientBalanceAfter,
            description: dto.description ?? `Transfer from ${userId}`,
            idempotencyKey: creditIdempotencyKey,
          }),
        )

        await manager.update(Wallet, { id: lockedRecipient.id }, { balance: recipientBalanceAfter })

        return { senderBalanceAfter, debitTransaction, creditTransaction }
      })

      return ApiResponse.success(
        { balance: result.senderBalanceAfter },
        'Transfer completed successfully',
        200,
      )
    } catch (err) {
      if (debitIdempotencyKey && this.isUniqueViolation(err)) {
        const existing = await this.walletTransactionsRepo.findOne({ where: { idempotencyKey: debitIdempotencyKey } })
        if (existing) {
          return ApiResponse.success({ balance: existing.balanceAfter }, 'Transfer completed successfully', 200)
        }
      }
      throw err
    }
  }

  async allocateToChild(userId: string, dto: AllocateToChildDto) {
    if (this.centralEnabled) {
      const eventKey = dto.idempotencyKey || randomUUID()
      const mcomUserId = await this.resolveCentralUserId(userId)

      const result = await this.dataSource.transaction(async (manager) => {
        const childCard = await manager.findOne(ChildCard, {
          where: { id: dto.child_card_id },
          lock: { mode: 'pessimistic_write' },
        })
        if (!childCard) throw new NotFoundException('Child card not found')

        const withCard = await manager.findOne(ChildCard, {
          where: { id: dto.child_card_id },
          relations: { card: true },
        })
        if (!withCard || withCard.card.ownerId !== userId) {
          throw new ForbiddenException('Only the card owner can allocate funds to a child')
        }
        if (childCard.isLocked) {
          throw new ForbiddenException('This subcard allocation is locked and cannot be modified')
        }
        if (childCard.relationshipType === 'FRIEND' && !childCard.canUseWallet) {
          throw new ForbiddenException('Friend subcards cannot draw from the shared cash wallet')
        }

        if (childCard.lastAllocationKey === eventKey) {
          const balance = await this.mcomWallet.getBalance(mcomUserId).catch(() => null)
          return {
            alreadyProcessed: true,
            walletAllocation: childCard.walletAllocation ?? 0,
            balance: balance?.balance ?? null,
          }
        }

        const reference = `vcards:child-allocation:${eventKey}`.slice(0, 255)
        const debitKey = this.mcomWallet.idempotencyKey('child-allocation', userId, eventKey)

        let receipt
        try {
          receipt = await this.mcomWallet.debit(
            mcomUserId,
            dto.amount,
            {
              category: 'PURCHASE',
              description: `Allocation to child card ${dto.child_card_id}`,
              reference,
              metadata: { childCardId: dto.child_card_id },
            },
            debitKey,
          )
        } catch (err) {
          this.rethrowCentralError(err as McomWalletError)
        }

        const newAllocation = Number(((childCard.walletAllocation ?? 0) + dto.amount).toFixed(2))
        try {
          await manager.update(
            ChildCard,
            { id: dto.child_card_id },
            { walletAllocation: newAllocation, lastAllocationKey: eventKey },
          )
        } catch (err) {
          await this.mcomWallet
            .credit(
              mcomUserId,
              dto.amount,
              { category: 'REFUND', description: `Refund — child allocation failed ${reference}`, reference },
              this.mcomWallet.idempotencyKey('child-allocation-refund', userId, eventKey),
            )
            .catch(() => undefined)
          throw err
        }

        return {
          alreadyProcessed: false,
          walletAllocation: newAllocation,
          balance: receipt.balanceAfter,
        }
      })

      return ApiResponse.success(
        { wallet_allocation: result.walletAllocation, balance: result.balance },
        result.alreadyProcessed ? 'Funds already allocated to child card' : 'Funds allocated to child card',
        200,
      )
    }

    const eventKey = dto.idempotencyKey || null
    const outcome = await this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      })
      if (!wallet) throw new NotFoundException('Wallet not found. Create one first.')
      if (wallet.status !== 'active') throw new BadRequestException('Wallet is not active')

      const childCard = await manager.findOne(ChildCard, {
        where: { id: dto.child_card_id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!childCard) throw new NotFoundException('Child card not found')

      const cardWithOwner = await manager.findOne(ChildCard, {
        where: { id: dto.child_card_id },
        relations: { card: true },
      })
      if (!cardWithOwner || cardWithOwner.card.ownerId !== userId) {
        throw new ForbiddenException('Only the card owner can allocate funds to a child')
      }
      if (childCard.isLocked) {
        throw new ForbiddenException('This subcard allocation is locked and cannot be modified')
      }
      if (childCard.relationshipType === 'FRIEND' && !childCard.canUseWallet) {
        throw new ForbiddenException('Friend subcards cannot draw from the shared cash wallet')
      }
      if (eventKey && childCard.lastAllocationKey === eventKey) {
        return {
          alreadyProcessed: true,
          newAllocation: childCard.walletAllocation ?? 0,
          senderBalanceAfter: wallet.balance,
        }
      }
      if (wallet.balance < dto.amount) {
        throw new BadRequestException('Insufficient wallet balance for this allocation')
      }

      const newAllocation = Number(((childCard.walletAllocation ?? 0) + dto.amount).toFixed(2))
      const senderBalanceAfter = Number((wallet.balance - dto.amount).toFixed(2))

      await manager.save(
        this.walletTransactionsRepo.create({
          walletId: wallet.id,
          type: 'DEBIT',
          amount: dto.amount,
          balanceAfter: senderBalanceAfter,
          description: `Allocation to child card ${dto.child_card_id}`,
          idempotencyKey: eventKey ? `local-child-alloc:${userId}:${eventKey}` : null,
        }),
      )

      await manager.update(Wallet, { id: wallet.id }, { balance: senderBalanceAfter })
      await manager.update(
        ChildCard,
        { id: dto.child_card_id },
        { walletAllocation: newAllocation, ...(eventKey ? { lastAllocationKey: eventKey } : {}) },
      )

      return { alreadyProcessed: false, newAllocation, senderBalanceAfter }
    })

    return ApiResponse.success(
      { wallet_allocation: outcome.newAllocation, balance: outcome.senderBalanceAfter },
      outcome.alreadyProcessed ? 'Funds already allocated to child card' : 'Funds allocated to child card',
      200,
    )
  }

  private async getOwnedWallet(userId: string) {
    const wallet = await this.walletsRepo.findOne({ where: { userId } })

    if (!wallet) throw new NotFoundException('Wallet not found. Create one first.')

    return wallet
  }
}