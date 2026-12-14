import { Injectable, BadRequestException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { UsersService } from '../users/users.service'
import { User } from '../users/entities/user.entity'
import { AuthService } from '../auth/auth.service'
import { RolesService } from '../roles/roles.service'
import { ApiResponse } from '../../lib/utils/api-response'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { UpdateProfileDto } from './dto/update-profile.dto'
import { UpdateSettingsDto } from './dto/update-settings.dto'
import { Card, CardType } from '../cards/entities/card.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { Wallet } from '../finance/entities/wallet.entity'

@Injectable()
export class ProfileService {
  constructor(
    private usersService: UsersService,
    private authService: AuthService,
    private rolesService: RolesService,
    @InjectRepository(Card) private cardsRepo: Repository<Card>,
    @InjectRepository(ChildCard) private childCardsRepo: Repository<ChildCard>,
    @InjectRepository(Wallet) private walletsRepo: Repository<Wallet>,
  ) {}

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId)
    if (!user) throw new BadRequestException('User not found')

    const roles = await this.rolesService.getRoleNamesForUser(userId)
    return ApiResponse.success(UserResponseDto.fromEntity(user, roles), 'Profile retrieved', 200)
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.usersService.findById(userId)
    if (!user) throw new BadRequestException('User not found')

    const patch: Record<string, unknown> = {}

    if (dto.first_name !== undefined) patch.firstName = dto.first_name
    if (dto.last_name !== undefined) patch.lastName = dto.last_name
    if (dto.phone !== undefined) patch.phone = dto.phone

    if (dto.email !== undefined && dto.email !== user.email) {
      const taken = await this.usersService.findByEmail(dto.email)
      if (taken && taken.id !== user.id) throw new BadRequestException('Email already in use')

      patch.email = dto.email

      // A changed email must be verified again before it is trusted.
      patch.isVerified = false
      patch.emailVerifiedAt = null
    }

    const updated = await this.usersService.update(user.id, patch as Partial<User>)

    if (!updated) return ApiResponse.success(null, 'Profile updated', 200)
    const roles = await this.rolesService.getRoleNamesForUser(user.id)
    return ApiResponse.success(UserResponseDto.fromEntity(updated, roles), 'Profile updated', 200)
  }

  async getSettings(userId: string) {
    const user = await this.usersService.findById(userId)
    if (!user) throw new BadRequestException('User not found')

    return ApiResponse.success(
      {
        language: user.language,
        theme_mode: user.themeMode,
        notification_prefs: user.notificationPrefs ?? {},
      },
      'Settings retrieved',
      200,
    )
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    const user = await this.usersService.findById(userId)
    if (!user) throw new BadRequestException('User not found')

    const patch: Record<string, unknown> = {}

    if (dto.language !== undefined) patch.language = dto.language
    if (dto.theme_mode !== undefined) patch.themeMode = dto.theme_mode
    if (dto.notification_prefs !== undefined) {
      patch.notificationPrefs = { ...(user.notificationPrefs ?? {}), ...dto.notification_prefs }
    }

    const updated = await this.usersService.update(user.id, patch as Partial<User>)

    return ApiResponse.success(
      updated
        ? {
            language: updated.language,
            theme_mode: updated.themeMode,
            notification_prefs: updated.notificationPrefs ?? {},
          }
        : null,
      'Settings updated',
      200,
    )
  }

  // Soft-deactivates the account: the row is kept, every session is revoked, and
  // the user can no longer authenticate or access the application.
  async deactivate(userId: string) {
    const user = await this.usersService.findById(userId)
    if (!user) throw new BadRequestException('User not found')

    await this.usersService.update(user.id, { status: 'deactivated' })

    await this.authService.revokeAllSessions(user.id)

    return ApiResponse.message('Account deactivated', 200)
  }

  async getUsageStats(userId: string) {
    const [businessVcards, consumerVcards, businessCards, consumerStoreCards] = await Promise.all([
      this.cardsRepo.count({ where: { ownerId: userId, type: CardType.BUSINESS_VCARD } }),
      this.cardsRepo.count({ where: { ownerId: userId, type: CardType.CONSUMER_VCARD } }),
      this.cardsRepo.count({ where: { ownerId: userId, type: CardType.BUSINESS_CARD } }),
      this.cardsRepo.count({ where: { ownerId: userId, type: CardType.CONSUMER_STORE_CARD } }),
    ])

    const childCardRows = await this.childCardsRepo
      .createQueryBuilder('cc')
      .innerJoin('cc.card', 'card')
      .where('card.owner_id = :userId', { userId })
      .getMany()

    const additionalCards = childCardRows.length
    const familyAllocations = childCardRows.filter(
      (row) =>
        (row.relationshipType ??
          (String(row.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FAMILY',
    ).length
    const friendAllocations = childCardRows.filter(
      (row) =>
        (row.relationshipType ??
          (String(row.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FRIEND',
    ).length

    let totalWalletBalance = 0
    if (childCardRows.length > 0) {
      const childIds = [...new Set(childCardRows.map(r => r.childId))]
      const wallets = await this.walletsRepo
        .createQueryBuilder('w')
        .where('w.user_id IN (:...childIds)', { childIds })
        .getMany()
      totalWalletBalance = wallets.reduce((sum, w) => sum + Number(w.balance), 0)
    }

    return ApiResponse.success({
      business_vcards: businessVcards,
      consumer_vcards: consumerVcards,
      business_cards: businessCards,
      consumer_cards: consumerStoreCards,
      family_allocations: familyAllocations,
      friend_allocations: friendAllocations,
      additional_cards: additionalCards,
      total_wallet_balance: totalWalletBalance,
    }, 'Usage stats retrieved', 200)
  }
}
