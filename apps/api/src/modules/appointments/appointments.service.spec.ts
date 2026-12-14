import { BadRequestException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { AppointmentsService } from './appointments.service'
import { Appointment } from './entities/appointment.entity'
import { Availability } from './entities/availability.entity'
import { BookingRule } from './entities/booking-rule.entity'
import { BusinessesService } from '../businesses/businesses.service'
import { ServicesService } from '../services/services.service'

const BUSINESS_ID = 'b1'

const isoDate = (daysFromNow: number) => {
  const date = new Date()
  date.setDate(date.getDate() + daysFromNow)
  return date.toISOString().slice(0, 10)
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

const makeRule = (overrides: Partial<BookingRule> = {}): BookingRule =>
  ({
    id: 'rule-1',
    businessId: BUSINESS_ID,
    enabled: true,
    defaultDuration: 60,
    buffer: 15,
    leadTimeHours: 24,
    advanceWindowDays: 30,
    requirePayment: false,
    confirmationMessage: null,
    cancellationPolicy: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  }) as BookingRule

const makeAppointment = (overrides: Partial<Appointment> = {}): Appointment =>
  ({
    id: 'appt-1',
    businessId: BUSINESS_ID,
    serviceId: null,
    service: null,
    customerName: 'Jane Doe',
    customerEmail: 'jane@example.com',
    customerPhone: null,
    date: isoDate(5),
    startTime: '10:00',
    endTime: '11:00',
    status: 'pending',
    notes: null,
    isPaid: false,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  }) as Appointment

describe('AppointmentsService', () => {
  let service: AppointmentsService
  let appointmentsRepo: {
    findOne: jest.Mock
    find: jest.Mock
    create: jest.Mock
    save: jest.Mock
    update: jest.Mock
    delete: jest.Mock
  }
  let availabilityRepo: { find: jest.Mock }
  let bookingRulesRepo: { findOne: jest.Mock }
  let businessesService: { findOne: jest.Mock; findOwned: jest.Mock }
  let servicesService: { findOne: jest.Mock; list: jest.Mock }

  beforeEach(async () => {
    appointmentsRepo = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve({ id: 'appt-1', ...value })),
      update: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
    }
    availabilityRepo = { find: jest.fn().mockResolvedValue([]) }
    bookingRulesRepo = { findOne: jest.fn().mockResolvedValue(makeRule()) }
    businessesService = {
      findOne: jest.fn().mockResolvedValue({ id: BUSINESS_ID, hours: [] }),
      findOwned: jest.fn().mockResolvedValue({ id: BUSINESS_ID }),
    }
    servicesService = { findOne: jest.fn(), list: jest.fn().mockResolvedValue({ data: [] }) }

    const module = await Test.createTestingModule({
      providers: [
        AppointmentsService,
        { provide: getRepositoryToken(Appointment), useValue: appointmentsRepo },
        { provide: getRepositoryToken(Availability), useValue: availabilityRepo },
        { provide: getRepositoryToken(BookingRule), useValue: bookingRulesRepo },
        { provide: BusinessesService, useValue: businessesService },
        { provide: ServicesService, useValue: servicesService },
      ],
    }).compile()

    service = module.get(AppointmentsService)
  })

  describe('public booking lifecycle', () => {
    const openOn = (date: string) => {
      availabilityRepo.find.mockResolvedValue([
        { dayOfWeek: weekdayOf(date), startTime: '09:00', endTime: '17:00', isClosed: false },
      ])
    }

    it('creates a pending appointment and derives the end time from the default duration', async () => {
      const date = isoDate(5)
      openOn(date)
      appointmentsRepo.findOne.mockResolvedValue(makeAppointment({ date }))

      const result = await service.book(BUSINESS_ID, {
        customer_name: 'Jane Doe',
        customer_email: 'jane@example.com',
        date,
        start_time: '10:00',
      })

      expect(result.data).toMatchObject({
        business_id: BUSINESS_ID,
        status: 'pending',
        start_time: '10:00',
        end_time: '11:00',
        is_paid: false,
      })
      expect(appointmentsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending', startTime: '10:00', endTime: '11:00' }),
      )
    })

    it('honours a service duration when one is selected', async () => {
      const date = isoDate(5)
      openOn(date)
      servicesService.findOne.mockResolvedValue({ id: 'svc-1', businessId: BUSINESS_ID, duration: 30 })
      appointmentsRepo.findOne.mockResolvedValue(makeAppointment({ date, endTime: '10:30' }))

      const result = await service.book(BUSINESS_ID, {
        customer_name: 'Jane Doe',
        customer_email: 'jane@example.com',
        service_id: 'svc-1',
        date,
        start_time: '10:00',
      })

      expect(result.data!.end_time).toBe('10:30')
    })

    it('rejects bookings when the business has booking disabled', async () => {
      bookingRulesRepo.findOne.mockResolvedValue(makeRule({ enabled: false }))

      await expect(
        service.book(BUSINESS_ID, {
          customer_name: 'Jane Doe',
          customer_email: 'jane@example.com',
          date: isoDate(5),
          start_time: '10:00',
        }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })

    it('rejects a booking that is inside the lead time', async () => {
      bookingRulesRepo.findOne.mockResolvedValue(makeRule({ leadTimeHours: 48 }))
      const date = isoDate(1)

      await expect(
        service.book(BUSINESS_ID, {
          customer_name: 'Jane Doe',
          customer_email: 'jane@example.com',
          date,
          start_time: '10:00',
        }),
      ).rejects.toThrow(/at least 48 hours notice/)
    })

    it('rejects a booking that falls outside the weekly availability', async () => {
      availabilityRepo.find.mockResolvedValue([])

      await expect(
        service.book(BUSINESS_ID, {
          customer_name: 'Jane Doe',
          customer_email: 'jane@example.com',
          date: isoDate(5),
          start_time: '20:00',
        }),
      ).rejects.toThrow(/No availability/)
    })

    it('falls back to a default weekly schedule when no availability or business hours are configured', async () => {
      availabilityRepo.find.mockResolvedValue([])
      businessesService.findOne.mockResolvedValue({ id: BUSINESS_ID, hours: [] })

      const config = await service.getPublicBookingConfig(BUSINESS_ID)
      expect(config.data!.availability).toHaveLength(6)
      expect(config.data!.availability[0]).toMatchObject({ start_time: '09:00', end_time: '17:00', is_closed: false })

      const date = isoDate(10)
      const result = await service.getPublicSlots(BUSINESS_ID, date)
      if (weekdayOf(date) !== 0) {
        expect(result.data!.slots.length).toBeGreaterThan(0)
      }
    })

    it('rejects a booking that conflicts with an existing appointment, including the buffer', async () => {
      const date = isoDate(5)
      openOn(date)
      appointmentsRepo.find.mockResolvedValue([
        makeAppointment({ date, startTime: '10:30', endTime: '11:30', status: 'confirmed' }),
      ])

      await expect(
        service.book(BUSINESS_ID, {
          customer_name: 'Jane Doe',
          customer_email: 'jane@example.com',
          date,
          start_time: '10:00',
        }),
      ).rejects.toThrow(/conflicts with an existing appointment/)
    })

    it('ignores cancelled appointments when checking for conflicts', async () => {
      const date = isoDate(5)
      openOn(date)
      appointmentsRepo.find.mockResolvedValue([
        makeAppointment({ date, startTime: '10:30', endTime: '11:30', status: 'cancelled' }),
      ])
      appointmentsRepo.findOne.mockResolvedValue(makeAppointment({ date }))

      await expect(
        service.book(BUSINESS_ID, {
          customer_name: 'Jane Doe',
          customer_email: 'jane@example.com',
          date,
          start_time: '10:00',
        }),
      ).resolves.toBeDefined()
    })

    it('returns no bookable slots beyond the advance window', async () => {
      const date = isoDate(40)
      availabilityRepo.find.mockResolvedValue([
        { dayOfWeek: weekdayOf(date), startTime: '09:00', endTime: '17:00', isClosed: false },
      ])

      const result = await service.getPublicSlots(BUSINESS_ID, date)

      expect(result.data!.slots).toEqual([])
    })

    it('returns the published slots filtered by availability', async () => {
      const date = isoDate(10)
      availabilityRepo.find.mockResolvedValue([
        { dayOfWeek: weekdayOf(date), startTime: '09:00', endTime: '11:00', isClosed: false },
      ])

      const result = await service.getPublicSlots(BUSINESS_ID, date)

      expect(result.data).toMatchObject({ enabled: true, duration: 60 })
      expect(result.data!.slots).toEqual(['09:00', '09:30', '10:00'])
    })

    it('reports booking as disabled instead of returning slots', async () => {
      bookingRulesRepo.findOne.mockResolvedValue(makeRule({ enabled: false }))

      const result = await service.getPublicSlots(BUSINESS_ID, isoDate(5))

      expect(result.data).toMatchObject({ enabled: false, slots: [] })
    })
  })

  describe('business actions', () => {
    it('confirms an appointment and updates the paid flag', async () => {
      const appointment = makeAppointment()
      appointmentsRepo.findOne
        .mockResolvedValueOnce(appointment)
        .mockResolvedValueOnce({ ...appointment, status: 'confirmed', isPaid: true })

      const result = await service.updateStatus('appt-1', 'owner-1', {
        status: 'confirmed',
        is_paid: true,
      })

      expect(businessesService.findOwned).toHaveBeenCalledWith(BUSINESS_ID, 'owner-1')
      expect(appointmentsRepo.update).toHaveBeenCalledWith(
        { id: 'appt-1' },
        { status: 'confirmed', isPaid: true },
      )
      expect(result.data).toMatchObject({ status: 'confirmed', is_paid: true })
    })

    it('reschedules an appointment after validating availability', async () => {
      const date = isoDate(6)
      const appointment = makeAppointment()
      availabilityRepo.find.mockResolvedValue([
        { dayOfWeek: weekdayOf(date), startTime: '09:00', endTime: '17:00', isClosed: false },
      ])
      appointmentsRepo.findOne
        .mockResolvedValueOnce(appointment)
        .mockResolvedValueOnce({ ...appointment, date, startTime: '14:00', endTime: '15:00' })

      const result = await service.reschedule('appt-1', 'owner-1', {
        date,
        start_time: '14:00',
      })

      expect(appointmentsRepo.update).toHaveBeenCalledWith(
        { id: 'appt-1' },
        { date, startTime: '14:00', endTime: '15:00' },
      )
      expect(result.data).toMatchObject({ start_time: '14:00', end_time: '15:00' })
    })
  })

  describe('consumer actions', () => {
    it('lets the matching customer cancel a pending appointment', async () => {
      const appointment = makeAppointment()
      appointmentsRepo.findOne
        .mockResolvedValueOnce(appointment)
        .mockResolvedValueOnce({ ...appointment, status: 'cancelled' })

      const result = await service.cancelForCustomer('appt-1', 'JANE@example.com')

      expect(appointmentsRepo.update).toHaveBeenCalledWith({ id: 'appt-1' }, { status: 'cancelled' })
      expect(result.data!.status).toBe('cancelled')
    })

    it('does not let a different email cancel someone else’s appointment', async () => {
      appointmentsRepo.findOne.mockResolvedValue(makeAppointment())

      await expect(service.cancelForCustomer('appt-1', 'other@example.com')).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })

    it('moves a customer reschedule request back to pending for the business', async () => {
      const date = isoDate(6)
      const appointment = makeAppointment()
      availabilityRepo.find.mockResolvedValue([
        { dayOfWeek: weekdayOf(date), startTime: '09:00', endTime: '17:00', isClosed: false },
      ])
      appointmentsRepo.findOne
        .mockResolvedValueOnce(appointment)
        .mockResolvedValueOnce({ ...appointment, date, startTime: '15:00', status: 'pending' })

      const result = await service.rescheduleForCustomer('appt-1', 'jane@example.com', {
        date,
        start_time: '15:00',
      })

      expect(appointmentsRepo.update).toHaveBeenCalledWith({ id: 'appt-1' }, { status: 'pending' })
      expect(result.data!.status).toBe('pending')
    })

    it('refuses to reschedule a cancelled appointment', async () => {
      appointmentsRepo.findOne.mockResolvedValue(makeAppointment({ status: 'cancelled' }))

      await expect(
        service.rescheduleForCustomer('appt-1', 'jane@example.com', {
          date: isoDate(6),
          start_time: '15:00',
        }),
      ).rejects.toThrow(/Cancelled appointments cannot be rescheduled/)
    })
  })
})
