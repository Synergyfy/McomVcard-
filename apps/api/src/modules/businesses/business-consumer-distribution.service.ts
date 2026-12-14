import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { randomBytes } from 'crypto'
import { MoreThan, Repository } from 'typeorm'
import { Business } from './entities/business.entity'
import { ConsumerCardIssuance } from '../consumer/entities/consumer-card-issuance.entity'
import { Card, CardAudience } from '../cards/entities/card.entity'
import { Template } from '../cards/entities/template.entity'
import { User } from '../users/entities/user.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { MailService } from '../mail/mail.service'
import { escapeHtml } from '../mail/html-escape.util'

export interface IssueConsumerCardDto {
  email: string
  template_id?: string
}

@Injectable()
export class BusinessConsumerDistributionService {
  constructor(
    @InjectRepository(Business) private readonly businessesRepo: Repository<Business>,
    @InjectRepository(ConsumerCardIssuance) private readonly issuancesRepo: Repository<ConsumerCardIssuance>,
    @InjectRepository(Card) private readonly cardsRepo: Repository<Card>,
    @InjectRepository(Template) private readonly templatesRepo: Repository<Template>,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    @InjectRepository(ActivityLog) private readonly activityRepo: Repository<ActivityLog>,
    private readonly capabilities: CapabilitiesService,
    private readonly mail: MailService,
  ) {}

  private async ownedBusiness(businessId: string, ownerId: string): Promise<Business> {
    const business = await this.businessesRepo.findOne({ where: { id: businessId } })
    if (!business) throw new NotFoundException('Business not found')
    if (business.ownerId !== ownerId) throw new ForbiddenException('You do not own this business')
    return business
  }

  private normalizeEmail(email: string): string {
    return String(email || '').trim().toLowerCase()
  }

  private claimUrl(token: string): string {
    const base = String(process.env.WEB_PUBLIC_URL || process.env.API_PUBLIC_URL || 'http://localhost:9023')
      .replace(/\/+$/, '')
      .replace(/\/api$/, '')
    return `${base}/claim-card/${token}`
  }

  private serialize(issuance: ConsumerCardIssuance) {
    return {
      id: issuance.id,
      business_id: issuance.businessId,
      email: issuance.email,
      template_id: issuance.templateId,
      status: issuance.status,
      token: issuance.token,
      claim_url: this.claimUrl(issuance.token),
      expires_at: issuance.expiresAt,
      claimed_by_user_id: issuance.claimedByUserId,
      claimed_card_id: issuance.claimedCardId,
      created_at: issuance.createdAt,
      updated_at: issuance.updatedAt,
    }
  }

  private async quotaLimit(business: Business): Promise<number> {
    const resolved = await this.capabilities.resolveForUser(business.ownerId).catch(() => null)
    const configured = resolved?.quotas?.maxConsumerCardsIssued
    return typeof configured === 'number' ? configured : 50
  }

  private async usedQuota(businessId: string): Promise<number> {
    const [cards, pending] = await Promise.all([
      this.cardsRepo.count({
        where: [
          { issuedByBusinessId: businessId, audience: CardAudience.CONSUMER },
          { businessId, audience: CardAudience.CONSUMER },
        ],
      }),
      this.issuancesRepo.count({ where: { businessId, status: 'pending', expiresAt: MoreThan(new Date()) } }),
    ])
    return cards + pending
  }

  private async resolveTemplate(templateId?: string): Promise<Template> {
    if (templateId) {
      const template = await this.templatesRepo.findOne({ where: { id: templateId } })
      if (!template || template.status !== 'published' || template.isConsumer === false) {
        throw new BadRequestException('The selected template is not a published consumer template')
      }
      return template
    }
    const template =
      (await this.templatesRepo.findOne({
        where: { status: 'published', isConsumer: true },
        order: { createdAt: 'ASC' },
      })) ??
      (await this.templatesRepo.findOne({ where: { status: 'published' }, order: { createdAt: 'ASC' } }))
    if (!template) throw new BadRequestException('No published consumer template is available')
    return template
  }

  async issue(ownerId: string, businessId: string, dto: IssueConsumerCardDto) {
    const business = await this.ownedBusiness(businessId, ownerId)
    const email = this.normalizeEmail(dto.email)
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('A valid consumer email is required')
    }

    const duplicate = await this.issuancesRepo.findOne({
      where: { businessId, email, status: 'pending', expiresAt: MoreThan(new Date()) },
    })
    if (duplicate) {
      throw new ConflictException('A pending card invitation already exists for this email')
    }

    const template = await this.resolveTemplate(dto.template_id)
    const limit = await this.quotaLimit(business)
    if (limit >= 0) {
      const used = await this.usedQuota(business.id)
      if (used >= limit) {
        throw new ForbiddenException(
          `This business has reached its consumer VCard issuance limit (${limit}). Ask MCOM Support to increase the plan allowance.`,
        )
      }
    }

    const issuance = await this.issuancesRepo.save(
      this.issuancesRepo.create({
        businessId: business.id,
        issuedByUserId: ownerId,
        email,
        templateId: template.id,
        status: 'pending',
        token: randomBytes(24).toString('hex'),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      }),
    )

    await this.activityRepo
      .save(
        this.activityRepo.create({
          businessId: business.id,
          userId: ownerId,
          type: 'consumer_card_issuance',
          title: `Invited ${email} to receive a Consumer VCard`,
          description: `Template: ${template.name}`,
          metadata: { issuanceId: issuance.id, templateId: template.id, email },
        }),
      )
      .catch(() => undefined)

    await this.sendEmail(business, issuance)

    return this.serialize(issuance)
  }

  async list(ownerId: string, businessId: string) {
    await this.ownedBusiness(businessId, ownerId)
    const now = new Date()
    const items = await this.issuancesRepo.find({
      where: { businessId },
      order: { createdAt: 'DESC' },
    })
    for (const item of items) {
      if (item.status === 'pending' && item.expiresAt.getTime() <= now.getTime()) {
        item.status = 'expired'
        await this.issuancesRepo.update({ id: item.id }, { status: 'expired' }).catch(() => undefined)
      }
    }
    return items.map((item) => this.serialize(item))
  }

  async resend(ownerId: string, businessId: string, issuanceId: string) {
    const business = await this.ownedBusiness(businessId, ownerId)
    const issuance = await this.issuancesRepo.findOne({ where: { id: issuanceId, businessId } })
    if (!issuance) throw new NotFoundException('Issuance not found')
    if (issuance.status !== 'pending') {
      throw new BadRequestException('Only pending issuances can be resent')
    }
    issuance.expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    const saved = await this.issuancesRepo.save(issuance)
    await this.sendEmail(business, saved)
    return this.serialize(saved)
  }

  async revoke(ownerId: string, businessId: string, issuanceId: string) {
    await this.ownedBusiness(businessId, ownerId)
    const issuance = await this.issuancesRepo.findOne({ where: { id: issuanceId, businessId } })
    if (!issuance) throw new NotFoundException('Issuance not found')
    if (issuance.status === 'claimed') {
      throw new BadRequestException('A claimed card cannot be revoked here')
    }
    issuance.status = 'revoked'
    const saved = await this.issuancesRepo.save(issuance)
    return this.serialize(saved)
  }

  async claimForUser(userId: string, token: string) {
    const issuance = await this.issuancesRepo.findOne({ where: { token } })
    if (!issuance) throw new NotFoundException('Card invitation not found')
    if (issuance.status !== 'pending') {
      throw new BadRequestException('This card invitation is no longer active')
    }
    if (issuance.expiresAt.getTime() <= Date.now()) {
      issuance.status = 'expired'
      await this.issuancesRepo.save(issuance).catch(() => undefined)
      throw new BadRequestException('This card invitation has expired')
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } })
    if (!user) throw new NotFoundException('Consumer account not found')
    if (this.normalizeEmail(user.email) !== this.normalizeEmail(issuance.email)) {
      throw new ForbiddenException('This invitation was issued to a different email address')
    }

    const business = await this.businessesRepo.findOne({ where: { id: issuance.businessId } })
    if (!business || business.status !== 'active') {
      throw new BadRequestException('The issuing business is not active')
    }

    return { issuance, templateId: issuance.templateId }
  }

  async markClaimed(issuance: ConsumerCardIssuance, userId: string, cardId: string) {
    issuance.status = 'claimed'
    issuance.claimedByUserId = userId
    issuance.claimedCardId = cardId
    return this.issuancesRepo.save(issuance)
  }

  private async sendEmail(business: Business, issuance: ConsumerCardIssuance) {
    const url = this.claimUrl(issuance.token)
    const safeBusiness = escapeHtml(business.name)
    const safeUrl = escapeHtml(url)
    await this.mail
      .sendMail({
        to: issuance.email,
        subject: `${business.name} sent you a Consumer VCard`,
        text: `${business.name} invited you to receive their Consumer VCard.\n\nClaim it: ${url}\n\nThis link expires in 14 days.`,
        html: `<p><strong>${safeBusiness}</strong> invited you to receive their Consumer VCard.</p><p><a href="${safeUrl}">Claim your card</a></p><p>This link expires in 14 days.</p>`,
      })
      .catch(() => undefined)
  }
}
