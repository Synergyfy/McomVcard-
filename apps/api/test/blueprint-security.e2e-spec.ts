import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './app-init';
import { RolesService } from '../src/modules/roles/roles.service';

describe('Blueprint Security & Domain Flows (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let ownerToken: string;
  let ownerId: string;
  let staffToken: string;
  let customer1Token: string;
  let customer1Id: string;
  let customer1Email: string;
  let customer2Token: string;
  let customer2Id: string;
  let customer3Id: string;

  let businessId: string;
  let businessCardId: string;
  let businessCardSlug: string;
  let consumerCardId: string;
  let tempSubscriptionId: string | null = null;
  let tempMembershipId: string | null = null;
  let tempQrId: string | null = null;
  const createdVoucherIds: string[] = [];
  const createdChildCardIds: string[] = [];
  let originalComingSoon: Record<string, any> | null = null;

  beforeAll(async () => {
    app = await createTestApp();

    const adminLogin = await request(app.getHttpServer())
      .post('/api/admin/auth/login')
      .send({ email: 'admin@centralhubsolution.com', password: 'AdminPass2026!' });
    adminToken = adminLogin.body.data.token;

    const ownerLogin = await request(app.getHttpServer())
      .post('/api/login')
      .send({ email: 'owner@example.com', password: 'owner123' });
    ownerToken = ownerLogin.body.data.token;
    ownerId = ownerLogin.body.data.user.id;

    const staffLogin = await request(app.getHttpServer())
      .post('/api/login')
      .send({ email: 'staff@example.com', password: 'staff123' });
    staffToken = staffLogin.body.data.token;

    // Ensure owner has an active business plan for capability-gated endpoints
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

    // Register fresh CUSTOMER users
    const c1 = await request(app.getHttpServer())
      .post('/api/register')
      .send({ email: `bp-c1-${Date.now()}@e2e.example.com`, password: 'Test1234!', firstName: 'Cust', lastName: 'One' });
    customer1Token = c1.body.data.token;
    customer1Id = c1.body.data.user.id;
    customer1Email = c1.body.data.user.email;

    const c2 = await request(app.getHttpServer())
      .post('/api/register')
      .send({ email: `bp-c2-${Date.now()}@e2e.example.com`, password: 'Test1234!', firstName: 'Cust', lastName: 'Two' });
    customer2Token = c2.body.data.token;
    customer2Id = c2.body.data.user.id;

    const c3 = await request(app.getHttpServer())
      .post('/api/register')
      .send({ email: `bp-c3-${Date.now()}@e2e.example.com`, password: 'Test1234!', firstName: 'Cust', lastName: 'Three' });
    customer3Id = c3.body.data.user.id;

    // Grant canonical CUSTOMER role to newly registered consumer test accounts
    // (POST /api/register assigns USER by default; JwtStrategy resolves fresh DB roles)
    const rolesService = app.get(RolesService);
    await rolesService.ensureRole('CUSTOMER');
    await Promise.all([
      rolesService.assignRoleByName(customer1Id, 'CUSTOMER'),
      rolesService.assignRoleByName(customer2Id, 'CUSTOMER'),
      rolesService.assignRoleByName(customer3Id, 'CUSTOMER'),
    ]);

    // Create business & business VCard owned by owner
    const bizRes = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: `BP Security Biz ${Date.now()}`, description: 'Blueprint E2E business' });
    businessId = bizRes.body.data.id;

    const cardRes = await request(app.getHttpServer())
      .post('/api/cards')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        slug: `bp-biz-card-${Date.now()}`,
        type: 'BUSINESS_VCARD',
        card_product: 'VCARD',
        audience: 'BUSINESS',
        business_id: businessId,
      });
    businessCardId = cardRes.body.data.id;
    businessCardSlug = cardRes.body.data.slug;

    // Issue a real eCard entitlement to customer1; POST /cards accepts
    // business issuance only when backed by an active offer, campaign, or
    // entitlement assigned to the consumer.
    const issuanceRes = await request(app.getHttpServer())
      .post('/api/ecards')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        business_id: businessId,
        assigned_to_user_id: customer1Id,
        title: 'Consumer VCard issuance entitlement',
        value: 10,
        expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
      })
      .expect(201);
    const issuanceECardId = issuanceRes.body.data.id;
    createdVoucherIds.push(issuanceECardId);

    // Create consumer VCard via verified business issuance
    const cCardRes = await request(app.getHttpServer())
      .post('/api/cards')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        slug: `bp-cust-card-${Date.now()}`,
        type: 'CONSUMER_VCARD',
        card_product: 'VCARD',
        audience: 'CONSUMER',
        acquisition_source: 'business_issuance',
        acquisition_reference_id: issuanceECardId,
        business_id: businessId,
      })
      .expect(201);
    consumerCardId = cCardRes.body.data.id;
  }, 30_000);

  afterAll(async () => {
    for (const id of createdChildCardIds) {
      await request(app.getHttpServer())
        .delete(`/api/child-cards/${id}`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .catch(() => undefined);
    }
    if (tempQrId) {
      await request(app.getHttpServer())
        .delete(`/api/qr-codes/${tempQrId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .catch(() => undefined);
    }
    for (const id of createdVoucherIds) {
      await request(app.getHttpServer())
        .post(`/api/ecards/${id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .catch(() => undefined);
    }
    if (consumerCardId) {
      await request(app.getHttpServer())
        .delete(`/api/cards/${consumerCardId}`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .catch(() => undefined);
    }
    if (businessCardId) {
      await request(app.getHttpServer())
        .delete(`/api/cards/${businessCardId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .catch(() => undefined);
    }
    if (businessId) {
      await request(app.getHttpServer())
        .delete(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .catch(() => undefined);
    }
    if (tempMembershipId) {
      await request(app.getHttpServer())
        .delete(`/api/memberships/${tempMembershipId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .catch(() => undefined);
    }
    if (tempSubscriptionId) {
      await request(app.getHttpServer())
        .delete(`/api/admin/subscribed-plans/${tempSubscriptionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .catch(() => undefined);
    }
    if (originalComingSoon) {
      await request(app.getHttpServer())
        .patch('/api/admin/coming-soon/mcom_rewards')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          badge_text: originalComingSoon.badge_text,
          is_visible: originalComingSoon.is_visible,
        })
        .catch(() => undefined);
    }
    await app.close();
  }, 30_000);

  describe('SEC-01 & SEC-02: Card IDOR, Public DTO PII omission & server passcode unlock', () => {
    it('blocks non-owner IDOR on private card endpoints (403)', async () => {
      const privateGets = [
        `/api/cards/${businessCardId}`,
        `/api/cards/${businessCardId}/resolved`,
        `/api/cards/by-slug/${businessCardSlug}`,
        `/api/cards/${businessCardId}/sections`,
        `/api/cards/${businessCardId}/centre-controls`,
        `/api/cards/${businessCardId}/stats`,
        `/api/cards/${businessCardId}/activity`,
      ];

      for (const path of privateGets) {
        await request(app.getHttpServer())
          .get(path)
          .set('Authorization', `Bearer ${customer1Token}`)
          .expect(403);
      }

      await request(app.getHttpServer())
        .get(`/api/cards/${businessCardId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(403);
    });

    it('omits owner.email publicly, strips protected sections, and verifies passcode server-side', async () => {
      await request(app.getHttpServer())
        .patch(`/api/cards/${businessCardId}/sections`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send([
          {
            schema_id: 'public-bio',
            name: 'Public Bio',
            enabled: true,
            sort_order: 0,
            content: { values: { summary: 'Visible to everyone' } },
          },
          {
            schema_id: 'vip-secret',
            name: 'VIP Secret',
            enabled: true,
            sort_order: 1,
            content: { values: { secretCode: 'HIDDEN-VALUE-999' } },
          },
        ])
        .expect(200);

      await request(app.getHttpServer())
        .post(`/api/cards/${businessCardId}/access`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          is_enabled: true,
          password: 'Passcode123!',
          hint: 'E2E hint',
          public_sections: ['public-bio'],
          protected_section_ids: ['vip-secret'],
          access_expiry: 'never',
        })
        .expect(201);

      const pubRes = await request(app.getHttpServer())
        .get(`/api/cards/public/${businessCardSlug}/resolved`)
        .expect(200);

      const pubData = pubRes.body.data;
      expect(pubData.owner).toBeTruthy();
      expect(pubData.owner.email).toBeUndefined();
      expect(pubData.is_passcode_protected).toBe(true);

      const publicSec = pubData.sections.find((s: any) => s.schema_id === 'public-bio');
      const secretSec = pubData.sections.find((s: any) => s.schema_id === 'vip-secret');
      expect(publicSec.content?.values?.summary).toBe('Visible to everyone');
      expect(secretSec.locked).toBe(true);
      expect(secretSec.protected).toBe(true);
      expect(secretSec.content).toEqual({});

      await request(app.getHttpServer())
        .post(`/api/cards/public/${businessCardSlug}/unlock`)
        .send({ password: 'WrongPassword1!' })
        .expect(401);

      const unlockRes = await request(app.getHttpServer())
        .post(`/api/cards/public/${businessCardSlug}/unlock`)
        .send({ password: 'Passcode123!' })
        .expect(200);

      expect(unlockRes.body.data.unlocked).toBe(true);
      expect(unlockRes.body.data.unlock_token).toBeDefined();
      const unlockedSecret = unlockRes.body.data.sections.find((s: any) => s.schema_id === 'vip-secret');
      expect(unlockedSecret.content?.values?.secretCode).toBe('HIDDEN-VALUE-999');
    });
  });

  describe('SEC-04: cross-user user-record IDOR', () => {
    it('blocks reading another user\'s family cards and share content (403)', async () => {
      await request(app.getHttpServer())
        .get(`/api/users/${customer2Id}/family-cards`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get(`/api/users/${customer2Id}/share-content`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(403);
    });

    it('minimises the by-email lookup payload', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users/by-email/owner@example.com')
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(200);

      const data = res.body.data;
      expect(data.id).toBeDefined();
      expect(data.email).toBe('owner@example.com');
      expect(data.password).toBeUndefined();
      expect(data.passwordHash).toBeUndefined();
      expect(data.refreshToken).toBeUndefined();
      expect(data.mcomAccessToken).toBeUndefined();
    });
  });

  describe('SEC-03: eCard RBAC, redemption rules & idempotent atomic deduction', () => {
    it('rejects CUSTOMER eCard issuance (403) and enforces valid_from, minimum_spend, idempotencyKey & atomic deduction', async () => {
      await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ title: 'Unauthorized eCard', value: 25 })
        .expect(403);

      // Future valid_from eCard cannot be redeemed yet
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const futureEnd = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
      const futureRes = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          assigned_to_user_id: customer1Id,
          title: 'Future eCard',
          value: 50,
          valid_from: futureStart,
          expires_at: futureEnd,
        })
        .expect(201);
      const futureId = futureRes.body.data.id;
      createdVoucherIds.push(futureId);

      await request(app.getHttpServer())
        .post(`/api/ecards/${futureId}/redeem`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ amount: 10 })
        .expect(400);

      // Active eCard with minimum_spend & idempotency
      const activeRes = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          assigned_to_user_id: customer1Id,
          title: 'Active £40 eCard',
          value: 40,
          minimum_spend: 25,
          valid_from: new Date(Date.now() - 60_000).toISOString(),
          expires_at: futureEnd,
        })
        .expect(201);
      const ecardId = activeRes.body.data.id;
      createdVoucherIds.push(ecardId);

      // Foreign customer cannot read or redeem
      await request(app.getHttpServer())
        .get(`/api/ecards/${ecardId}`)
        .set('Authorization', `Bearer ${customer2Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/ecards/${ecardId}/redeem`)
        .set('Authorization', `Bearer ${customer2Token}`)
        .send({ amount: 10, order_amount: 30 })
        .expect(403);

      // Below minimum_spend rejected
      await request(app.getHttpServer())
        .post(`/api/ecards/${ecardId}/redeem`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ amount: 10, order_amount: 10 })
        .expect(400);

      // Partial redemption with idempotency key
      const idemKey1 = `e2e-redeem-${Date.now()}-1`;
      const partialRes = await request(app.getHttpServer())
        .post(`/api/ecards/${ecardId}/redeem`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ amount: 15, order_amount: 30, idempotency_key: idemKey1 })
        .expect(201);
      expect(Number(partialRes.body.data.remaining_balance)).toBe(25);
      expect(partialRes.body.data.status).toBe('partially_redeemed');

      // Replaying same idempotency key does NOT deduct twice
      const replayRes = await request(app.getHttpServer())
        .post(`/api/ecards/${ecardId}/redeem`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ amount: 15, order_amount: 30, idempotency_key: idemKey1 })
        .expect(201);
      expect(Number(replayRes.body.data.remaining_balance)).toBe(25);

      // Full remaining redemption
      const idemKey2 = `e2e-redeem-${Date.now()}-2`;
      const finalRes = await request(app.getHttpServer())
        .post(`/api/ecards/${ecardId}/redeem`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ amount: 25, order_amount: 30, idempotency_key: idemKey2 })
        .expect(201);
      expect(Number(finalRes.body.data.remaining_balance)).toBe(0);
      expect(finalRes.body.data.status).toBe('REDEEMED');
    });
  });

  describe('eCard distribution: email-bound and open claim', () => {
    it('lets an email-bound consumer claim by code and rejects another email', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          recipient_email: customer1Email,
          title: `Email claim ${Date.now()}`,
          value: 15,
          allowed_business_ids: [businessId],
        })
        .expect(201)

      const voucher = created.body.data
      createdVoucherIds.push(voucher.id)
      expect(voucher.recipient_email).toBe(customer1Email)
      expect(voucher.assigned_to_user_id).toBe(customer1Id)
      expect(voucher.status).toBe('ASSIGNED')
      expect(voucher.claim_url).toContain('/c/ecards?claim=')

      await request(app.getHttpServer())
        .post('/api/ecards/claim')
        .set('Authorization', `Bearer ${customer2Token}`)
        .send({ code: voucher.code })
        .expect(403)

      const claimed = await request(app.getHttpServer())
        .post('/api/ecards/claim')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ code: voucher.code, idempotency_key: `claim-${voucher.id}` })
        .expect(200)

      expect(claimed.body.data.assigned_to_user_id).toBe(customer1Id)
      expect(claimed.body.data.status).toBe('ASSIGNED')

      // Release the consumer-level active-eCard slot for later SEC-03 cases.
      await request(app.getHttpServer())
        .post(`/api/ecards/${voucher.id}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201)
    })

    it('verifies and redeems an eCard at the issuing business with idempotency', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          assigned_to_user_id: customer2Id,
          title: `Counter redemption ${Date.now()}`,
          value: 20,
          minimum_spend: 10,
          allowed_business_ids: [businessId],
        })
        .expect(201)

      const voucher = created.body.data
      createdVoucherIds.push(voucher.id)

      const verify = await request(app.getHttpServer())
        .post('/api/ecards/redeem/verify')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          code: voucher.code,
          business_id: businessId,
          order_amount: 15,
        })
        .expect(200)

      expect(verify.body.data.eligible).toBe(true)
      expect(verify.body.data.holder.id).toBe(customer2Id)
      expect(verify.body.data.eCard.remaining_balance).toBe(20)

      const belowMin = await request(app.getHttpServer())
        .post('/api/ecards/redeem/verify')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          code: voucher.code,
          business_id: businessId,
          order_amount: 5,
        })
        .expect(200)
      expect(belowMin.body.data.eligible).toBe(false)

      const idempotencyKey = `counter-${voucher.id}`
      const first = await request(app.getHttpServer())
        .post('/api/ecards/redeem/confirm')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('idempotency-key', idempotencyKey)
        .send({
          code: voucher.code,
          business_id: businessId,
          order_amount: 15,
          amount: 5,
          idempotency_key: idempotencyKey,
        })
        .expect(200)

      expect(Number(first.body.data.remaining_balance)).toBe(15)

      const replay = await request(app.getHttpServer())
        .post('/api/ecards/redeem/confirm')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('idempotency-key', idempotencyKey)
        .send({
          code: voucher.code,
          business_id: businessId,
          order_amount: 15,
          amount: 5,
          idempotency_key: idempotencyKey,
        })
        .expect(200)

      expect(Number(replay.body.data.remaining_balance)).toBe(15)

      const history = await request(app.getHttpServer())
        .get('/api/ecards/redemptions')
        .query({ business_id: businessId })
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
      expect(Array.isArray(history.body.data)).toBe(true)
      expect(history.body.data.some((row: any) => row.voucher_id === voucher.id)).toBe(true)

      await request(app.getHttpServer())
        .post(`/api/ecards/${voucher.id}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201)
    })

    it('creates a pending claim link for an unregistered recipient email', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          recipient_email: `unregistered-${Date.now()}@e2e.example.com`,
          title: `Pending email claim ${Date.now()}`,
          value: 10,
        })
        .expect(201)

      const voucher = created.body.data
      createdVoucherIds.push(voucher.id)
      expect(voucher.status).toBe('AVAILABLE')
      expect(voucher.assigned_to_user_id).toBeNull()
      expect(voucher.claim_url).toContain('/c/ecards?claim=')

      await request(app.getHttpServer())
        .post(`/api/ecards/${voucher.id}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201)
    })

    it('allows exactly one consumer to claim an open-claim eCard', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          open_claim: true,
          title: `Open claim ${Date.now()}`,
          value: 5,
        })
        .expect(201)

      const voucher = created.body.data
      createdVoucherIds.push(voucher.id)
      expect(voucher.claim_url).toContain('/c/ecards?claim=')
      const claimToken = new URL(voucher.claim_url).searchParams.get('claim')
      expect(claimToken).toBeTruthy()

      const claimed = await request(app.getHttpServer())
        .post('/api/ecards/claim')
        .set('Authorization', `Bearer ${customer2Token}`)
        .send({ token: claimToken })
        .expect(200)

      expect(claimed.body.data.assigned_to_user_id).toBe(customer2Id)

      const repeat = await request(app.getHttpServer())
        .post('/api/ecards/claim')
        .set('Authorization', `Bearer ${customer2Token}`)
        .send({ token: claimToken })
        .expect(200)
      expect(repeat.body.message).toBe('eCard already claimed')

      await request(app.getHttpServer())
        .post('/api/ecards/claim')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ code: voucher.code })
        .expect(400)

      await request(app.getHttpServer())
        .post(`/api/ecards/${voucher.id}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201)
    })
  })

  describe('SEC-06: Subcards FAMILY vs FRIEND, limits, lock & Admin unlock decision', () => {
    it('enforces FRIEND wallet restriction, tier limits, lock immutability, and Admin unlock approval', async () => {
      // Assign Bronze tier (familyCardLimit: 2, friendCardLimit: 1) to customer1
      const tiersRes = await request(app.getHttpServer())
        .get('/api/membership-tiers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const tiers = tiersRes.body?.data ?? [];
      const bronze = tiers.find((t: any) => String(t.name).toLowerCase() === 'bronze') || tiers[0];
      expect(bronze).toBeDefined();

      const memRes = await request(app.getHttpServer())
        .post('/api/memberships')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          user_id: customer1Id,
          membership_tier_id: bronze.id,
          started_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
        })
        .expect(201);
      tempMembershipId = memRes.body.data.id;

      // FRIEND subcard cannot draw from shared wallet -> 403
      await request(app.getHttpServer())
        .post('/api/child-cards')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          card_id: consumerCardId,
          child_id: customer2Id,
          relationship_type: 'FRIEND',
          can_view: true,
          can_use_wallet: true,
          wallet_allocation: 10,
        })
        .expect(403);

      // Valid FAMILY subcard #1
      const fam1 = await request(app.getHttpServer())
        .post('/api/child-cards')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          card_id: consumerCardId,
          child_id: customer2Id,
          relationship_type: 'FAMILY',
          can_view: true,
          can_use_wallet: true,
          wallet_allocation: 20,
        })
        .expect(201);
      const subcardId1 = fam1.body.data.id;
      createdChildCardIds.push(subcardId1);

      // Valid FAMILY subcard #2 (reaches Bronze limit if limit is 2)
      const familyLimit = Number(bronze.family_card_limit ?? bronze.familyCardLimit ?? 2);
      if (familyLimit >= 2) {
        const fam2 = await request(app.getHttpServer())
          .post('/api/child-cards')
          .set('Authorization', `Bearer ${customer1Token}`)
          .send({
            card_id: consumerCardId,
            child_id: customer3Id,
            relationship_type: 'FAMILY',
            can_view: true,
            can_use_wallet: false,
          })
          .expect(201);
        createdChildCardIds.push(fam2.body.data.id);
      }

      // Lock subcard #1
      const lockRes = await request(app.getHttpServer())
        .post(`/api/child-cards/${subcardId1}/lock`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(200);
      expect(lockRes.body.data.is_locked).toBe(true);

      // Locked subcard rejects PATCH and DELETE -> 403
      await request(app.getHttpServer())
        .patch(`/api/child-cards/${subcardId1}`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ can_view: false })
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/child-cards/${subcardId1}`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(403);

      // Request unlock -> 200
      const reqUnlock = await request(app.getHttpServer())
        .post(`/api/child-cards/${subcardId1}/request-unlock`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ reason: 'Switch slot to friend' })
        .expect(200);
      expect(reqUnlock.body.data.unlock_status).toBe('requested');

      // Admin sees it in unlock queue
      const queueRes = await request(app.getHttpServer())
        .get('/api/admin/subcards/unlock-requests?status=requested')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const foundInQueue = (queueRes.body.data ?? []).some((item: any) => item.id === subcardId1);
      expect(foundInQueue).toBe(true);

      // Admin approves unlock & reassigns to FRIEND
      const decRes = await request(app.getHttpServer())
        .post(`/api/admin/subcards/${subcardId1}/unlock-decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          decision: 'approve',
          relationship_type: 'FRIEND',
          note: 'Approved by E2E test',
        })
        .expect(201);
      expect(decRes.body.data.is_locked).toBe(false);
      expect(decRes.body.data.unlock_status).toBe('approved');
      expect(decRes.body.data.relationship_type).toBe('FRIEND');
      expect(decRes.body.data.can_use_wallet).toBe(false);
    });
  });

  describe('SEC-07, SEC-11, SEC-12 & SEC-17: Acquisition, Admin RBAC & Sort Allowlists', () => {
    it('rejects direct CUSTOMER CONSUMER_VCARD creation without approved acquisition (403)', async () => {
      await request(app.getHttpServer())
        .post('/api/cards')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          slug: `direct-consumer-${Date.now()}`,
          type: 'CONSUMER_VCARD',
          card_product: 'VCARD',
          audience: 'CONSUMER',
        })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/cards')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          slug: `forged-grant-${Date.now()}`,
          type: 'CONSUMER_VCARD',
          card_product: 'VCARD',
          audience: 'CONSUMER',
          acquisition_source: 'admin_grant',
        })
        .expect(403);
    });

    it('rejects non-admin membership assignment, wallet self-credit & cashback rule edits (403)', async () => {
      await request(app.getHttpServer())
        .post('/api/memberships')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ membership_tier_id: '00000000-0000-4000-8000-000000000001' })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/wallet/transactions')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ type: 'CREDIT', amount: 500, description: 'Self credit exploit' })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/cashback/rules')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ percentage: 99 })
        .expect(403);
    })

    it('returns a 200 unlinked wallet summary for local accounts without an MCOM identity', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/payments/wallet')
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(200);

      expect(res.body.data).toMatchObject({
        enabled: false,
        linked: false,
        balance: 0,
        availableBalance: 0,
        status: 'UNLINKED',
      });
      expect(res.body.data.topUpUrl).toBeTruthy();
    })

    it('persists notification preferences and scopes usage stats to the owner', async () => {
      await request(app.getHttpServer())
        .patch('/api/users/me/settings')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ notification_prefs: { reward_reminders: false, promotional_offers: true } })
        .expect(200);

      const settings = await request(app.getHttpServer())
        .get('/api/users/me/settings')
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(200);
      expect(settings.body.data.notification_prefs).toMatchObject({
        reward_reminders: false,
        promotional_offers: true,
      });

      const ownStats = await request(app.getHttpServer())
        .get('/api/users/me/usage-stats')
        .set('Authorization', `Bearer ${customer1Token}`)
        .expect(200);
      const otherStats = await request(app.getHttpServer())
        .get('/api/users/me/usage-stats')
        .set('Authorization', `Bearer ${customer2Token}`)
        .expect(200);

      expect(ownStats.body.data.consumer_vcards).toBeGreaterThanOrEqual(1);
      expect(otherStats.body.data.consumer_vcards).toBe(0);
      expect(otherStats.body.data.additional_cards).toBe(0);
    });

    it('safely maps invalid/SQLi sort parameters on activity-logs and coupon-codes without 500', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/activity-logs')
        .query({ sort: 'created_at; DROP TABLE users;--', order: 'ASC' })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/admin/coupon-codes')
        .query({ sort: 'invalid_col; SELECT 1', order: 'DESC' })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/activity')
        .query({ limit: 10, offset: 0 })
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

  describe('Dynamic QR, Share/Exchange/Redeem & Coming Soon', () => {
    it('enforces QR active window/schedule and preserves top-level destination_type & destination', async () => {
      const futureStart = new Date(Date.now() + 3600_000).toISOString();
      const createQr = await request(app.getHttpServer())
        .post('/api/qr-codes')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          card_id: businessCardId,
          business_id: businessId,
          title: 'Scheduled Dynamic QR',
          destination_type: 'VCARD',
          destination: businessCardSlug,
          active_from: futureStart,
          enable_social_share_on_scan: true,
          share_payload: { message: 'Scan & share!' },
          max_scans: 100,
        })
        .expect(201);
      tempQrId = createQr.body.data.id;

      const scheduledResolve = await request(app.getHttpServer())
        .get(`/api/qr-codes/${tempQrId}/resolve`)
        .expect(200);
      expect(scheduledResolve.body.data.destination_type).toBe('VCARD');
      expect(scheduledResolve.body.data.destination).toBe(businessCardSlug);
      expect(scheduledResolve.body.data.active).toBe(false);
      expect(scheduledResolve.body.data.status).toBe('scheduled');

      await request(app.getHttpServer())
        .patch(`/api/qr-codes/${tempQrId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          active_from: new Date(Date.now() - 60_000).toISOString(),
          active_until: new Date(Date.now() + 3600_000).toISOString(),
        })
        .expect(200);

      const activeResolve = await request(app.getHttpServer())
        .get(`/api/qr-codes/${tempQrId}/resolve`)
        .expect(200);
      expect(activeResolve.body.data.destination_type).toBe('VCARD');
      expect(activeResolve.body.data.destination).toBe(businessCardSlug);
      expect(activeResolve.body.data.active).toBe(true);
      expect(activeResolve.body.data.status).toBe('active');
      expect(activeResolve.body.data.enable_social_share_on_scan).toBe(true);
    });

    it('supports Share, Contact Exchange, and unified Redeem verify/confirm', async () => {
      // Share
      const shareRes = await request(app.getHttpServer())
        .post('/api/shares')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ card_id: consumerCardId, platform: 'whatsapp' })
        .expect(201);
      expect(shareRes.body.data.platform).toBe('whatsapp');

      // Exchange
      const initEx = await request(app.getHttpServer())
        .post('/api/exchanges/initiate')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ initiator_card_id: consumerCardId, channel: 'qr', ttl_minutes: 15 })
        .expect(201);
      const exchangeCode = initEx.body.data.exchange_code;
      expect(exchangeCode).toBeDefined();

      const acceptEx = await request(app.getHttpServer())
        .post('/api/exchanges/accept')
        .set('Authorization', `Bearer ${customer2Token}`)
        .send({ exchange_code: exchangeCode })
        .expect(201);
      expect(acceptEx.body.data.status).toBe('completed');

      // Unified Redeem verify + confirm
      const redeemableRes = await request(app.getHttpServer())
        .post('/api/ecards')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          business_id: businessId,
          assigned_to_user_id: customer1Id,
          title: 'Unified Redeem £20',
          value: 20,
          expires_at: new Date(Date.now() + 86400_000).toISOString(),
        })
        .expect(201);
      const code = redeemableRes.body.data.code;
      createdVoucherIds.push(redeemableRes.body.data.id);

      const verifyRes = await request(app.getHttpServer())
        .post('/api/redeem/verify')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ code, business_id: businessId })
        .expect(200);
      expect(verifyRes.body.data.valid).toBe(true);

      const confirmRes = await request(app.getHttpServer())
        .post('/api/redeem/confirm')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ code, business_id: businessId, amount: 20, idempotency_key: `uni-redeem-${Date.now()}` })
        .expect(200);
      expect(confirmRes.body.data.status).toBe('REDEEMED');
      expect(confirmRes.body.data.remaining_balance).toBe(0);
    });

    it('serves admin-managed landing content on the public CMS endpoint', async () => {
      const key = `e2e_landing_${Date.now()}`;
      const created = await request(app.getHttpServer())
        .post('/api/admin/front-cms')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ key, value: 'public-probe', group: 'landing' })
        .expect(201);
      const id = created.body.data.id;

      const pub = await request(app.getHttpServer())
        .get('/api/cms/landing')
        .expect(200);
      expect((pub.body.data ?? []).some((entry: any) => entry.id === id && entry.value === 'public-probe')).toBe(true);

      await request(app.getHttpServer())
        .delete(`/api/admin/front-cms/${id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });

    it('lists and toggles Coming Soon modules via Admin', async () => {
      const adminList = await request(app.getHttpServer())
        .get('/api/admin/coming-soon')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const mcomRewards = (adminList.body.data ?? []).find((m: any) => m.key === 'mcom_rewards');
      expect(mcomRewards).toBeDefined();
      originalComingSoon = { badge_text: mcomRewards.badge_text, is_visible: mcomRewards.is_visible };

      await request(app.getHttpServer())
        .patch('/api/admin/coming-soon/mcom_rewards')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ badge_text: 'Launching Soon', is_visible: true })
        .expect(200);

      const publicList = await request(app.getHttpServer())
        .get('/api/coming-soon?audience=consumer')
        .expect(200);
      const updated = (publicList.body.data ?? []).find((m: any) => m.key === 'mcom_rewards');
      expect(updated?.badge_text).toBe('Launching Soon');
    });
  });
});
