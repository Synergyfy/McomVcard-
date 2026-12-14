import { Controller, Get, Post, Param, Body, HttpCode } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBody, ApiOkResponse, ApiNotFoundResponse, ApiBadRequestResponse, ApiUnauthorizedResponse } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { CardsService } from './cards.service'
import { TrackCardEventDto } from './dto/track-card-event.dto'
import { UnlockCardDto } from './dto/unlock-card.dto'

/**
 * Public (unauthenticated) card endpoints.
 *
 * Deliberately NOT behind JwtAuthGuard — views/scans/shares happen when
 * anyone opens a shared card link (/c/:slug), usually logged out.
 * The global ThrottlerGuard still applies for basic rate limiting.
 */
@ApiTags('cards')
@Controller('cards/public')
export class CardsPublicController {
  constructor(private readonly cardsService: CardsService) {}

  @Get('templates/:code')
  @ApiOperation({ summary: 'Get a published VCard template by builder code' })
  @ApiOkResponse({ description: 'Template retrieved' })
  @ApiNotFoundResponse({ description: 'Template not found' })
  async template(@Param('code') code: string) {
    return this.cardsService.findPublicTemplateByCode(code)
  }

  @Get(':slug/resolved')
  @ApiOperation({ summary: 'Get a public card with personalisation resolved' })
  @ApiOkResponse({ description: 'Resolved card retrieved' })
  @ApiNotFoundResponse({ description: 'Card not found' })
  async resolved(@Param('slug') slug: string) {
    return this.cardsService.findResolvedBySlug(slug)
  }

  @Post(':slug/unlock')
  @Throttle(10, 60)
  @HttpCode(200)
  @ApiOperation({
    summary: 'Verify passcode and unlock protected card sections',
    description: 'Verifies the passcode against CardAccess.passwordHash and returns the protected sections with a short-lived unlock token.',
  })
  @ApiBody({ type: UnlockCardDto })
  @ApiOkResponse({ description: 'Card unlocked' })
  @ApiUnauthorizedResponse({ description: 'Invalid passcode' })
  @ApiNotFoundResponse({ description: 'Card not found' })
  async unlock(@Param('slug') slug: string, @Body() body: UnlockCardDto) {
    return this.cardsService.unlockPublicCard(slug, body.password)
  }

  @Post(':slug/track')
  @ApiOperation({
    summary: 'Track a public card event',
    description: 'Records a view, scan or share against a card by its public slug. No authentication required. Increments the card counters and appends an analytics event.',
  })
  @ApiBody({ type: TrackCardEventDto })
  @ApiOkResponse({ description: 'Event tracked' })
  @ApiNotFoundResponse({ description: 'Card not found' })
  @ApiBadRequestResponse({ description: 'Invalid event type' })
  async track(@Param('slug') slug: string, @Body() body: TrackCardEventDto) {
    return this.cardsService.trackPublicEvent(slug, body.event)
  }
}
