import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './app-init';

describe('Cards (e2e)', () => {
  let app: INestApplication;
  let ownerToken: string;
  let adminToken: string;
  let customerToken: string;
  let businessId: string;
  let cardId: string;
  let cardSlug: string;
  let tempSubscriptionId: string | null = null;

  beforeAll(async () => {
    app = await createTestApp();

    const ownerLogin = await request(app.getHttpServer())
      .post('/api/login')
      .send({ email: 'owner@example.com', password: 'owner123' });
    ownerToken = ownerLogin.body.data.token;
    const ownerId = ownerLogin.body.data.user.id;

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

    const regRes = await request(app.getHttpServer())
      .post('/api/register')
      .send({ email: `card-cust-${Date.now()}@e2e.example.com`, password: 'Test1234!', firstName: 'Card', lastName: 'Customer' });
    customerToken = regRes.body.data.token;

    const bizRes = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: `Card Test Biz ${Date.now()}`, description: 'Test business for card e2e' });
    businessId = bizRes.body.data.id;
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

  describe('CRUD', () => {
    it('POST /api/cards — business owner creates card under business', () => {
      return request(app.getHttpServer())
        .post('/api/cards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ slug: `card-crud-${Date.now()}`, type: 'BUSINESS_VCARD', card_product: 'VCARD', audience: 'BUSINESS', business_id: businessId })
        .expect(201)
        .expect((res) => {
          cardId = res.body.data.id;
          cardSlug = res.body.data.slug;
          expect(res.body.data.slug).toBeDefined();
        });
    });

    it('GET /api/cards/by-slug/:slug — owner reads own card by slug', () => {
      return request(app.getHttpServer())
        .get(`/api/cards/by-slug/${cardSlug}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });

    it('PATCH /api/cards/:id — update own card', () => {
      return request(app.getHttpServer())
        .patch(`/api/cards/${cardId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ type: 'BUSINESS_VCARD' })
        .expect(200);
    });

    it('GET /api/users/me/cards — list my cards', () => {
      return request(app.getHttpServer())
        .get('/api/users/me/cards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

  describe('Auth & RBAC', () => {
    it('no token create → 401', () => {
      return request(app.getHttpServer())
        .post('/api/cards')
        .send({ slug: 'no-auth-card', type: 'BUSINESS_VCARD', card_product: 'VCARD', audience: 'BUSINESS', business_id: businessId })
        .expect(401);
    });

    it('CUSTOMER cannot create a business card or direct consumer VCard → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/cards')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ slug: `cust-biz-card-${Date.now()}`, type: 'BUSINESS_VCARD', card_product: 'VCARD', audience: 'BUSINESS', business_id: businessId })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/cards')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ slug: `cust-direct-${Date.now()}`, type: 'CONSUMER_VCARD', card_product: 'VCARD', audience: 'CONSUMER' })
        .expect(403);
    });
  });
});
