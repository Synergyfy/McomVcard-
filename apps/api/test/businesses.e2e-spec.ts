import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './app-init';

describe('Businesses (e2e)', () => {
  let app: INestApplication;
  let ownerToken: string;
  let staffToken: string;
  let customerToken: string;
  let adminToken: string;
  let businessId: string;
  let cardId: string;
  let tempSubscriptionId: string | null = null;

  beforeAll(async () => {
    app = await createTestApp();

    const ownerLogin = await request(app.getHttpServer())
      .post('/api/login')
      .send({ email: 'owner@example.com', password: 'owner123' });
    ownerToken = ownerLogin.body.data.token;
    const ownerId = ownerLogin.body.data.user.id;

    const staffLogin = await request(app.getHttpServer())
      .post('/api/login')
      .send({ email: 'staff@example.com', password: 'staff123' });
    staffToken = staffLogin.body.data.token;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/admin/auth/login')
      .send({ email: 'admin@centralhubsolution.com', password: 'AdminPass2026!' });
    adminToken = adminLogin.body.data.token;

    const plansRes = await request(app.getHttpServer())
      .get('/api/plans?audience=business')
      .set('Authorization', `Bearer ${adminToken}`);
    const rawPlans = plansRes.body?.data;
    const plans = Array.isArray(rawPlans) ? rawPlans : Array.isArray(rawPlans?.data) ? rawPlans.data : [];
    const targetPlan = plans.find((p: any) => p.level === 'Gold') || plans[0];
    if (targetPlan) {
      const now = new Date();
      const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      const subRes = await request(app.getHttpServer())
        .post('/api/admin/subscribed-plans')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          userId: ownerId,
          planId: targetPlan.id,
          status: 'active',
          startedAt: now.toISOString(),
          expiresAt: nextYear.toISOString(),
        });
      tempSubscriptionId = subRes.body?.data?.id ?? null;
    }

    const res = await request(app.getHttpServer())
      .post('/api/register')
      .send({ email: `biz-cust-${Date.now()}@e2e.example.com`, password: 'Test1234!', firstName: 'Biz', lastName: 'Customer' });
    customerToken = res.body.data.token;
  }, 30_000);

  afterAll(async () => {
    if (cardId) {
      await request(app.getHttpServer())
        .delete(`/api/cards/${cardId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .catch(() => undefined);
    }
    if (businessId) {
      await request(app.getHttpServer())
        .delete(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .catch(() => undefined);
    }
    if (tempSubscriptionId) {
      await request(app.getHttpServer())
        .delete(`/api/admin/subscribed-plans/${tempSubscriptionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .catch(() => undefined);
    }
    await app.close();
  }, 30_000);

  describe('CRUD & Ownership', () => {
    it('POST /api/businesses — business owner creates business', () => {
      return request(app.getHttpServer())
        .post('/api/businesses')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: `E2E Business ${Date.now()}`, description: 'Test business for e2e' })
        .expect(201)
        .expect((res) => {
          businessId = res.body.data.id;
          expect(res.body.data.name).toContain('E2E Business');
        });
    });

    it('POST /api/businesses — CUSTOMER is rejected with 403', () => {
      return request(app.getHttpServer())
        .post('/api/businesses')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ name: 'Forbidden Customer Biz', description: 'Should fail' })
        .expect(403);
    });

    it('GET /api/users/me/businesses — list mine', () => {
      return request(app.getHttpServer())
        .get('/api/users/me/businesses')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body.data)).toBe(true);
        });
    });

    it('GET /api/businesses/:id — owner can read by id', () => {
      return request(app.getHttpServer())
        .get(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });

    it('PATCH /api/businesses/:id — owner can update', () => {
      return request(app.getHttpServer())
        .patch(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: `Updated Business ${Date.now()}` })
        .expect(200);
    });

    it('GET /api/businesses/:id & PATCH — foreign user and CUSTOMER are rejected with 403', async () => {
      await request(app.getHttpServer())
        .get(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ name: 'Hijack Attempt' })
        .expect(403);

      await request(app.getHttpServer())
        .get(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });
  });

  describe('Cards under business', () => {
    it('POST /api/cards — create card under business', () => {
      return request(app.getHttpServer())
        .post('/api/cards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ slug: `e2e-card-${Date.now()}`, type: 'BUSINESS_VCARD', card_product: 'VCARD', audience: 'BUSINESS', business_id: businessId })
        .expect(201)
        .expect((res) => {
          cardId = res.body.data.id;
        });
    });

    it('GET /api/users/me/cards — list my cards', () => {
      return request(app.getHttpServer())
        .get('/api/users/me/cards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

  describe('Auth', () => {
    it('no token → 401', () => {
      return request(app.getHttpServer())
        .get('/api/users/me/businesses')
        .expect(401);
    });
  });
});
