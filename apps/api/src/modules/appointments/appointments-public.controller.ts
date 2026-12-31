import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger'
import { PublicCreateAppointmentDto, PublicSlotsQueryDto } from './dto/public-booking.dto'
import { AppointmentsService } from './appointments.service'

/**
 * Customer-facing booking API.
 *
 * These routes are intentionally unauthenticated: a customer scanning a
 * business QR or opening a shared card must be able to see availability and
 * request an appointment without first creating an MCOM account.
 */
@ApiTags('public-appointments')
@Controller('public/businesses/:id')
export class AppointmentsPublicController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get('booking-config')
  @ApiOperation({
    summary: 'Get public booking configuration',
    description: 'Booking rules, weekly availability and services for the card booking widget.',
  })
  @ApiOkResponse({ description: 'Booking configuration' })
  @ApiNotFoundResponse({ description: 'Business not found' })
  async bookingConfig(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.appointmentsService.getPublicBookingConfig(id)
  }

  @Get('availability')
  @ApiOperation({
    summary: 'List bookable times for a date',
    description: 'Returns start times that respect availability, lead time, advance window and existing bookings.',
  })
  @ApiOkResponse({ description: 'Bookable start times' })
  @ApiNotFoundResponse({ description: 'Business or service not found' })
  @ApiBadRequestResponse({ description: 'Invalid date or service' })
  async availability(@Param('id', new ParseUUIDPipe()) id: string, @Query() query: PublicSlotsQueryDto) {
    return this.appointmentsService.getPublicSlots(id, query.date, query.service_id)
  }

  @Post('appointments')
  @ApiOperation({
    summary: 'Request an appointment',
    description: 'Anonymous booking from a public business card. The appointment starts as pending until the business confirms it.',
  })
  @ApiCreatedResponse({ description: 'Appointment requested' })
  @ApiNotFoundResponse({ description: 'Business or service not found' })
  @ApiBadRequestResponse({ description: 'Invalid input, no availability, or booking rules violated' })
  async book(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: PublicCreateAppointmentDto) {
    return this.appointmentsService.bookPublic(id, body)
  }
}
