import 'dotenv/config';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApiApp } from '../server.ts';
import { createPool, db } from '../src/db/index.ts';
import { brands, products, users } from '../src/db/schema.ts';
import { ensureDatabaseSeeded } from '../src/db/seed.ts';

const RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

const TEST_TOKENS: Record<string, { uid: string; email: string }> = {
  'token-user-a': {
    uid: `test-user-a-${RUN_ID}`,
    email: `user-a-${RUN_ID}@example.test`,
  },
  'token-user-b': {
    uid: `test-user-b-${RUN_ID}`,
    email: `user-b-${RUN_ID}@example.test`,
  },
  'token-admin': {
    uid: `test-admin-${RUN_ID}`,
    email: `admin-${RUN_ID}@example.test`,
  },
};

async function mockVerifyIdToken(token: string): Promise<DecodedIdToken> {
  const entry = TEST_TOKENS[token];
  if (!entry) {
    throw new Error('Invalid test token');
  }
  return {
    uid: entry.uid,
    email: entry.email,
    aud: 'test-project',
    auth_time: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    firebase: { identities: {}, sign_in_provider: 'custom' },
    iat: Math.floor(Date.now() / 1000),
    iss: 'https://securetoken.google.com/test-project',
    sub: entry.uid,
  };
}

describe('Alternative Fashion Finder SaaS API Verification', () => {
  let server: http.Server;
  let baseUrl: string;
  let testBrandId: number;
  let originalPopularityScore: number;
  let originalPriceSegmentId: number;
  const createdTestBrandIds: number[] = [];

  before(async () => {
    await ensureDatabaseSeeded();

    const app = createApiApp({ verifyIdToken: mockVerifyIdToken });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Provision synthetic test users via /api/me/settings and elevate only token-admin in PostgreSQL
    for (const token of Object.keys(TEST_TOKENS)) {
      const res = await fetch(`${baseUrl}/api/me/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
    }

    await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.uid, TEST_TOKENS['token-admin'].uid));

    const [sampleBrand] = await db
      .select({
        id: brands.id,
        popularityScore: brands.popularityScore,
        priceSegmentId: brands.priceSegmentId,
      })
      .from(brands)
      .where(eq(brands.slug, 'stan-ray'))
      .limit(1);

    assert.ok(sampleBrand, 'Expected seeded brand stan-ray to exist');
    testBrandId = sampleBrand.id;
    originalPopularityScore = sampleBrand.popularityScore;
    originalPriceSegmentId = sampleBrand.priceSegmentId;
  });

  after(async () => {
    try {
      if (createdTestBrandIds.length > 0) {
        await db.delete(brands).where(inArray(brands.id, createdTestBrandIds));
      }

      if (testBrandId !== undefined) {
        await db
          .update(brands)
          .set({
            popularityScore: originalPopularityScore,
            priceSegmentId: originalPriceSegmentId,
          })
          .where(eq(brands.id, testBrandId));
      }

      const testUids = Object.values(TEST_TOKENS).map((t) => t.uid);
      await db.delete(users).where(inArray(users.uid, testUids));
    } finally {
      if (server) {
        await new Promise<void>((resolve, reject) =>
          server.close((err) => (err ? reject(err) : resolve())),
        );
      }
      await createPool().end();
    }
  });

  it('a) prevents User A from reading or modifying User B saved brands or settings (HTTP 403)', async () => {
    // Load User B's DB identity
    const userBSettingsRes = await fetch(`${baseUrl}/api/me/settings`, {
      headers: { Authorization: `Bearer token-user-b` },
    });
    assert.equal(userBSettingsRes.status, 200);
    const userB = (await userBSettingsRes.json()) as { id: number; uid: string };

    // User B saves a brand and updates settings
    const saveRes = await fetch(`${baseUrl}/api/saved-brands/toggle`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer token-user-b`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ brandId: testBrandId }),
    });
    assert.equal(saveRes.status, 200);
    const savePayload = (await saveRes.json()) as { saved: boolean; savedBrandIds: number[] };
    assert.equal(savePayload.saved, true);
    assert.ok(savePayload.savedBrandIds.includes(testBrandId));

    const patchBRes = await fetch(`${baseUrl}/api/me/settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-user-b`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ maxPopularityScore: 62, defaultBudgetSlug: 'accessible' }),
    });
    assert.equal(patchBRes.status, 200);

    // User A attempts cross-user read and delete on User B's saved brands (by numeric id and uid)
    const readSavedById = await fetch(`${baseUrl}/api/users/${userB.id}/saved-brands`, {
      headers: { Authorization: `Bearer token-user-a` },
    });
    assert.equal(readSavedById.status, 403);

    const readSavedByUid = await fetch(`${baseUrl}/api/users/${userB.uid}/saved-brands`, {
      headers: { Authorization: `Bearer token-user-a` },
    });
    assert.equal(readSavedByUid.status, 403);

    const deleteSavedRes = await fetch(
      `${baseUrl}/api/users/${userB.id}/saved-brands/${testBrandId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer token-user-a` },
      },
    );
    assert.equal(deleteSavedRes.status, 403);

    // User A attempts cross-user read and update on User B's settings
    const readSettingsRes = await fetch(`${baseUrl}/api/users/${userB.id}/settings`, {
      headers: { Authorization: `Bearer token-user-a` },
    });
    assert.equal(readSettingsRes.status, 403);

    const patchSettingsRes = await fetch(`${baseUrl}/api/users/${userB.id}/settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-user-a`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ maxPopularityScore: 15 }),
    });
    assert.equal(patchSettingsRes.status, 403);

    // Verify User B's saved brands and settings remain intact and accessible to User B
    const ownSavedRes = await fetch(`${baseUrl}/api/users/${userB.id}/saved-brands`, {
      headers: { Authorization: `Bearer token-user-b` },
    });
    assert.equal(ownSavedRes.status, 200);
    const ownSaved = (await ownSavedRes.json()) as { savedBrandIds: number[] };
    assert.ok(ownSaved.savedBrandIds.includes(testBrandId));

    const ownSettingsRes = await fetch(`${baseUrl}/api/users/${userB.id}/settings`, {
      headers: { Authorization: `Bearer token-user-b` },
    });
    assert.equal(ownSettingsRes.status, 200);
    const ownSettings = (await ownSettingsRes.json()) as { maxPopularityScore: number };
    assert.equal(ownSettings.maxPopularityScore, 62);

    // User B can delete their own saved brand
    const ownDeleteRes = await fetch(
      `${baseUrl}/api/users/${userB.id}/saved-brands/${testBrandId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer token-user-b` },
      },
    );
    assert.equal(ownDeleteRes.status, 200);
    const afterDelete = (await ownDeleteRes.json()) as {
      removed: boolean;
      savedBrandIds: number[];
    };
    assert.equal(afterDelete.removed, true);
    assert.ok(!afterDelete.savedBrandIds.includes(testBrandId));
  });

  it('b) returns 403 for regular user on PATCH /api/admin/brands/:id (DB unchanged) and 200 for admin', async () => {
    const newScore = originalPopularityScore === 51 ? 52 : 51;

    // Regular user must receive 403
    const userRes = await fetch(`${baseUrl}/api/admin/brands/${testBrandId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-user-a`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ popularityScore: newScore }),
    });
    assert.equal(userRes.status, 403);

    // Confirm PostgreSQL record was NOT modified
    const [afterUserAttempt] = await db
      .select({ popularityScore: brands.popularityScore })
      .from(brands)
      .where(eq(brands.id, testBrandId))
      .limit(1);
    assert.equal(afterUserAttempt.popularityScore, originalPopularityScore);

    // Admin user receives 200 and persists updated popularityScore
    const adminRes = await fetch(`${baseUrl}/api/admin/brands/${testBrandId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-admin`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ popularityScore: newScore }),
    });
    assert.equal(adminRes.status, 200);
    const adminPayload = (await adminRes.json()) as {
      brand: { id: number; popularityScore: number };
    };
    assert.equal(adminPayload.brand.id, testBrandId);
    assert.equal(adminPayload.brand.popularityScore, newScore);

    const [afterAdminUpdate] = await db
      .select({ popularityScore: brands.popularityScore })
      .from(brands)
      .where(eq(brands.id, testBrandId))
      .limit(1);
    assert.equal(afterAdminUpdate.popularityScore, newScore);

    // Restore original score immediately so subsequent search tests see original baseline
    await db
      .update(brands)
      .set({ popularityScore: originalPopularityScore })
      .where(eq(brands.id, testBrandId));
  });

  it('c) applies User A maxPopularityScore only to User A searches without affecting User B', async () => {
    // User A caps popularity at 35; User B resets to 100
    const setARes = await fetch(`${baseUrl}/api/me/settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-user-a`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ maxPopularityScore: 35 }),
    });
    assert.equal(setARes.status, 200);

    const setBRes = await fetch(`${baseUrl}/api/me/settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-user-b`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ maxPopularityScore: 100 }),
    });
    assert.equal(setBRes.status, 200);

    // Brand search for Acne Studios (budget: all)
    const searchA = await fetch(`${baseUrl}/api/search/brand`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer token-user-a`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ brandQuery: 'Acne Studios', budget: 'all' }),
    });
    assert.equal(searchA.status, 200);
    const dataA = (await searchA.json()) as {
      maxPopularityApplied?: number;
      alternatives: Array<{ name: string; popularityScore: number }>;
    };

    const searchB = await fetch(`${baseUrl}/api/search/brand`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer token-user-b`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ brandQuery: 'Acne Studios', budget: 'all' }),
    });
    assert.equal(searchB.status, 200);
    const dataB = (await searchB.json()) as {
      maxPopularityApplied?: number;
      alternatives: Array<{ name: string; popularityScore: number }>;
    };

    const searchAnon = await fetch(`${baseUrl}/api/search/brand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brandQuery: 'Acne Studios', budget: 'all' }),
    });
    assert.equal(searchAnon.status, 200);
    const dataAnon = (await searchAnon.json()) as {
      maxPopularityApplied?: number;
      alternatives: Array<{ name: string; popularityScore: number }>;
    };

    assert.equal(dataA.maxPopularityApplied, 35);
    assert.ok(dataA.alternatives.length > 0, 'Expected at least one low-popularity alternative');
    assert.ok(
      dataA.alternatives.every((b) => b.popularityScore <= 35),
      'All User A results must satisfy popularityScore <= 35',
    );

    assert.equal(dataB.maxPopularityApplied, undefined);
    assert.ok(
      dataB.alternatives.some((b) => b.popularityScore > 35),
      'User B should still receive brands with popularityScore > 35',
    );
    assert.ok(dataB.alternatives.length > dataA.alternatives.length);

    assert.equal(dataAnon.maxPopularityApplied, undefined);
    assert.ok(
      dataAnon.alternatives.some((b) => b.popularityScore > 35),
      'Unauthenticated callers should not be affected by User A settings',
    );
  });

  it('d) excludes the original brand and enforces budget tier filtering in alternative search', async () => {
    const cheaperRes = await fetch(`${baseUrl}/api/search/brand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brandQuery: 'Carhartt WIP', budget: 'cheaper' }),
    });
    assert.equal(cheaperRes.status, 200);
    const cheaperData = (await cheaperRes.json()) as {
      sourceBrand?: { id: number; slug: string; priceSegment: { tierRank: number } };
      alternatives: Array<{
        id: number;
        slug: string;
        priceSegment: { tierRank: number; maxPriceUsd: number };
      }>;
    };

    assert.equal(cheaperData.sourceBrand?.slug, 'carhartt-wip');
    assert.ok(cheaperData.alternatives.length > 0);
    assert.ok(
      cheaperData.alternatives.every(
        (b) =>
          b.id !== cheaperData.sourceBrand!.id &&
          b.slug !== 'carhartt-wip' &&
          b.priceSegment.tierRank < cheaperData.sourceBrand!.priceSegment.tierRank,
      ),
      'Cheaper tier results must exclude Carhartt WIP and have strictly lower tierRank',
    );

    const budgetRes = await fetch(`${baseUrl}/api/search/brand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brandQuery: 'The Row', budget: 'budget' }),
    });
    assert.equal(budgetRes.status, 200);
    const budgetData = (await budgetRes.json()) as {
      sourceBrand?: { id: number; slug: string };
      alternatives: Array<{
        id: number;
        slug: string;
        priceSegment: { slug: string; tierRank: number; maxPriceUsd: number };
      }>;
    };

    assert.equal(budgetData.sourceBrand?.slug, 'the-row');
    assert.ok(budgetData.alternatives.length > 0);
    assert.ok(
      budgetData.alternatives.every(
        (b) =>
          b.slug !== 'the-row' &&
          b.priceSegment.slug === 'budget' &&
          b.priceSegment.tierRank === 1 &&
          b.priceSegment.maxPriceUsd <= 130,
      ),
      'Budget tier results must exclude The Row and only include Budget-tier brands',
    );
  });

  it('e) enforces Admin Workspace RBAC (403 for user) and supports overview, users, paginated brands/products, and brand creation', async () => {
    // 1. Regular user receives 403 on every new admin endpoint
    const regularChecks = await Promise.all([
      fetch(`${baseUrl}/api/admin/overview`, {
        headers: { Authorization: `Bearer token-user-a` },
      }),
      fetch(`${baseUrl}/api/admin/users`, {
        headers: { Authorization: `Bearer token-user-a` },
      }),
      fetch(`${baseUrl}/api/admin/brands?page=1&limit=10`, {
        headers: { Authorization: `Bearer token-user-a` },
      }),
      fetch(`${baseUrl}/api/admin/products?page=1&limit=10`, {
        headers: { Authorization: `Bearer token-user-a` },
      }),
      fetch(`${baseUrl}/api/admin/brands`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer token-user-a`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `Unauthorized Label ${RUN_ID}`,
          originCountry: 'Sweden',
          foundedYear: 2020,
          description: 'Should be rejected.',
          primaryAesthetic: 'Scandinavian Minimalism',
          priceSegmentId: 2,
          popularityScore: 20,
        }),
      }),
    ]);

    for (const r of regularChecks) {
      assert.equal(r.status, 403);
    }

    // 2. Admin GET /api/admin/overview returns real counts without role-count fields
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer token-admin` },
    });
    assert.equal(overviewRes.status, 200);
    const overview = (await overviewRes.json()) as Record<string, number>;
    assert.ok(overview.totalBrands >= 33);
    assert.ok(overview.totalProducts > 0);
    assert.equal(overview.verifiedImages + overview.missingImages, overview.totalProducts);
    assert.ok(overview.totalUsers >= 2);
    assert.ok(overview.activeUsers30d >= 2);
    assert.equal(overview.adminCount, undefined);

    // 3. Admin GET /api/admin/users omits role, uid, saved lists, and tokens
    const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer token-admin` },
    });
    assert.equal(usersRes.status, 200);
    const usersPayload = (await usersRes.json()) as {
      users: Array<Record<string, unknown>>;
    };
    const testUserAEntry = usersPayload.users.find(
      (u) => u.email === TEST_TOKENS['token-user-a'].email,
    );
    assert.ok(testUserAEntry, 'Expected regular user A in /api/admin/users');
    assert.equal(testUserAEntry.role, undefined);
    assert.equal(testUserAEntry.uid, undefined);
    assert.equal(testUserAEntry.savedBrandIds, undefined);
    assert.ok(typeof testUserAEntry.lastActiveAt === 'string');
    assert.equal(typeof testUserAEntry.savedCount, 'number');

    // Admin account itself is excluded from the regular users list
    const adminEntry = usersPayload.users.find(
      (u) => u.email === TEST_TOKENS['token-admin'].email,
    );
    assert.equal(adminEntry, undefined);

    // 4. Paginated /api/admin/brands filtering
    const brandsRes = await fetch(`${baseUrl}/api/admin/brands?search=Stan&page=1&limit=5`, {
      headers: { Authorization: `Bearer token-admin` },
    });
    assert.equal(brandsRes.status, 200);
    const brandsPage = (await brandsRes.json()) as {
      items: Array<{ id: number; slug: string; productCount: number }>;
      total: number;
      page: number;
      limit: number;
    };
    assert.equal(brandsPage.page, 1);
    assert.equal(brandsPage.limit, 5);
    assert.ok(brandsPage.total >= 1);
    assert.ok(brandsPage.items.some((b) => b.slug === 'stan-ray'));

    // 5. Paginated /api/admin/products & PATCH /api/admin/products/:id (+ restore)
    const productsRes = await fetch(`${baseUrl}/api/admin/products?page=1&limit=5`, {
      headers: { Authorization: `Bearer token-admin` },
    });
    assert.equal(productsRes.status, 200);
    const productsPage = (await productsRes.json()) as {
      items: Array<{ id: number; imageUrl: string | null; priceUsd: number }>;
      total: number;
    };
    assert.ok(productsPage.items.length > 0);
    const sampleProduct = productsPage.items[0];

    const unsafeProductRes = await fetch(`${baseUrl}/api/admin/products/${sampleProduct.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer token-admin`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ imageUrl: 'javascript:alert(1)' }),
    });
    assert.equal(unsafeProductRes.status, 400);

    try {
      const updatedProductRes = await fetch(`${baseUrl}/api/admin/products/${sampleProduct.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer token-admin`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ priceUsd: sampleProduct.priceUsd + 5 }),
      });
      assert.equal(updatedProductRes.status, 200);
      const updatedPayload = (await updatedProductRes.json()) as {
        product: { priceUsd: number };
      };
      assert.equal(updatedPayload.product.priceUsd, sampleProduct.priceUsd + 5);
    } finally {
      await db
        .update(products)
        .set({ priceUsd: sampleProduct.priceUsd, imageUrl: sampleProduct.imageUrl })
        .where(eq(products.id, sampleProduct.id));
    }

    // 6. POST /api/admin/brands validation (400), creation (201), duplicate check (409)
    const badCreateRes = await fetch(`${baseUrl}/api/admin/brands`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer token-admin`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: '', originCountry: 'Japan' }),
    });
    assert.equal(badCreateRes.status, 400);

    const newBrandName = `Atelier Verify ${RUN_ID}`;
    const createRes = await fetch(`${baseUrl}/api/admin/brands`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer token-admin`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: newBrandName,
        originCountry: 'Japan',
        foundedYear: 2021,
        description: 'Automated test independent technical label.',
        primaryAesthetic: 'Technical Gorpcore',
        priceSegmentId: originalPriceSegmentId,
        popularityScore: 28,
        signatureMaterials: ['Ripstop Nylon'],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      brand: { id: number; name: string; monogram: string; aesthetics: Array<{ slug: string }> };
    };
    createdTestBrandIds.push(createdBody.brand.id);
    assert.equal(createdBody.brand.name, newBrandName);
    assert.ok(createdBody.brand.monogram.length >= 2);
    assert.ok(createdBody.brand.aesthetics.some((a) => a.slug === 'technical-gorpcore'));

    const dupCreateRes = await fetch(`${baseUrl}/api/admin/brands`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer token-admin`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: newBrandName,
        originCountry: 'Japan',
        foundedYear: 2021,
        description: 'Duplicate name attempt.',
        primaryAesthetic: 'Technical Gorpcore',
        priceSegmentId: originalPriceSegmentId,
        popularityScore: 28,
      }),
    });
    assert.equal(dupCreateRes.status, 409);
  });
});
