import { and, eq } from 'drizzle-orm';
import type { BudgetOptionSlug, UserRole, UserSettingsDTO } from '../types/fashion.ts';
import { db } from './index.ts';
import { brands, priceSegments, savedBrands, users } from './schema.ts';

const INITIAL_ADMIN_EMAIL = 'emilija.rybak07@gmail.com';

const VALID_BUDGET_SLUGS = new Set<BudgetOptionSlug>([
  'cheaper',
  'budget',
  'accessible',
  'mid-range',
  'contemporary',
  'all',
]);

function isConfiguredAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === INITIAL_ADMIN_EMAIL) return true;
  const envAdmins = (process.env['ADMIN_EMAILS'] ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return envAdmins.includes(normalized);
}

function normalizeRole(raw: string): UserRole {
  return raw === 'admin' ? 'admin' : 'user';
}

function normalizeBudgetSlug(raw: string): BudgetOptionSlug {
  return VALID_BUDGET_SLUGS.has(raw as BudgetOptionSlug)
    ? (raw as BudgetOptionSlug)
    : 'cheaper';
}

function toUserSettingsDTO(row: typeof users.$inferSelect): UserSettingsDTO {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    role: normalizeRole(row.role),
    defaultBudgetSlug: normalizeBudgetSlug(row.defaultBudgetSlug),
    maxPopularityScore: row.maxPopularityScore,
  };
}

export async function getOrCreateUser(uid: string, email: string): Promise<UserSettingsDTO> {
  try {
    const shouldBeAdmin = isConfiguredAdminEmail(email);
    const initialRole: UserRole = shouldBeAdmin ? 'admin' : 'user';
    const now = new Date();

    const updateSet: { email: string; role?: UserRole; lastActiveAt: Date } = {
      email,
      lastActiveAt: now,
    };
    if (shouldBeAdmin) {
      updateSet.role = 'admin';
    }

    const result = await db
      .insert(users)
      .values({ uid, email, role: initialRole, lastActiveAt: now })
      .onConflictDoUpdate({
        target: users.uid,
        set: updateSet,
      })
      .returning();

    return toUserSettingsDTO(result[0]);
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function touchUserLastActive(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await db
      .update(users)
      .set({ lastActiveAt: new Date() })
      .where(eq(users.uid, uid));
  } catch (error) {
    console.error('Failed to update user lastActiveAt:', error);
  }
}

export async function getUserByUid(uid: string): Promise<UserSettingsDTO | null> {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows.length > 0 ? toUserSettingsDTO(rows[0]) : null;
  } catch (error) {
    console.error('Failed to load user record:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserSettingsByUid(
  uid: string,
  email: string,
): Promise<UserSettingsDTO> {
  return getOrCreateUser(uid, email);
}

export async function updateUserSettingsByUid(
  uid: string,
  email: string,
  updates: {
    defaultBudgetSlug?: BudgetOptionSlug;
    maxPopularityScore?: number;
  },
): Promise<UserSettingsDTO> {
  try {
    const user = await getOrCreateUser(uid, email);

    const setValues: {
      defaultBudgetSlug?: string;
      maxPopularityScore?: number;
    } = {};

    if (updates.defaultBudgetSlug !== undefined) {
      setValues.defaultBudgetSlug = updates.defaultBudgetSlug;
    }
    if (updates.maxPopularityScore !== undefined) {
      setValues.maxPopularityScore = updates.maxPopularityScore;
    }

    if (Object.keys(setValues).length === 0) {
      return user;
    }

    const [updated] = await db
      .update(users)
      .set(setValues)
      .where(eq(users.id, user.id))
      .returning();

    return toUserSettingsDTO(updated);
  } catch (error) {
    console.error('Failed to update user settings:', error);
    throw new Error('Failed to update user settings.', { cause: error });
  }
}

export async function getSavedBrandIdsForUid(uid: string): Promise<number[]> {
  try {
    const rows = await db
      .select({ brandId: savedBrands.brandId })
      .from(savedBrands)
      .innerJoin(users, eq(savedBrands.userId, users.id))
      .where(eq(users.uid, uid));
    return rows.map((r) => r.brandId);
  } catch (error) {
    console.error('Failed to fetch saved brands:', error);
    throw new Error('Failed to load saved brands.', { cause: error });
  }
}

export async function toggleSavedBrandForUid(
  uid: string,
  email: string,
  brandId: number,
): Promise<{ saved: boolean; savedBrandIds: number[] }> {
  try {
    const user = await getOrCreateUser(uid, email);

    const targetBrand = await db
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.id, brandId))
      .limit(1);

    if (targetBrand.length === 0) {
      throw new Error('Brand not found.');
    }

    const existing = await db
      .select({ id: savedBrands.id })
      .from(savedBrands)
      .where(and(eq(savedBrands.userId, user.id), eq(savedBrands.brandId, brandId)))
      .limit(1);

    let saved = false;
    if (existing.length > 0) {
      await db
        .delete(savedBrands)
        .where(and(eq(savedBrands.userId, user.id), eq(savedBrands.brandId, brandId)));
      saved = false;
    } else {
      await db.insert(savedBrands).values({
        userId: user.id,
        brandId,
      });
      saved = true;
    }

    const savedBrandIds = await getSavedBrandIdsForUid(uid);
    return { saved, savedBrandIds };
  } catch (error) {
    console.error('Failed to toggle saved brand:', error);
    if (error instanceof Error && error.message === 'Brand not found.') {
      throw error;
    }
    throw new Error('Failed to update saved brand.', { cause: error });
  }
}

export async function deleteSavedBrandForUid(
  uid: string,
  email: string,
  brandId: number,
): Promise<{ removed: boolean; savedBrandIds: number[] }> {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(savedBrands)
      .where(and(eq(savedBrands.userId, user.id), eq(savedBrands.brandId, brandId)))
      .returning({ id: savedBrands.id });

    const savedBrandIds = await getSavedBrandIdsForUid(uid);
    return {
      removed: deleted.length > 0,
      savedBrandIds,
    };
  } catch (error) {
    console.error('Failed to delete saved brand:', error);
    throw new Error('Failed to remove saved brand.', { cause: error });
  }
}

export async function updateBrandAsAdmin(
  brandId: number,
  updates: {
    popularityScore?: number;
    priceSegmentId?: number;
  },
): Promise<{
  id: number;
  slug: string;
  name: string;
  popularityScore: number;
  priceSegmentId: number;
}> {
  const existingBrand = await db
    .select({ id: brands.id })
    .from(brands)
    .where(eq(brands.id, brandId))
    .limit(1);

  if (existingBrand.length === 0) {
    throw new Error('Brand not found.');
  }

  if (updates.priceSegmentId !== undefined) {
    const existingSegment = await db
      .select({ id: priceSegments.id })
      .from(priceSegments)
      .where(eq(priceSegments.id, updates.priceSegmentId))
      .limit(1);
    if (existingSegment.length === 0) {
      throw new Error('Price segment not found.');
    }
  }

  const setValues: { popularityScore?: number; priceSegmentId?: number } = {};
  if (updates.popularityScore !== undefined) {
    setValues.popularityScore = updates.popularityScore;
  }
  if (updates.priceSegmentId !== undefined) {
    setValues.priceSegmentId = updates.priceSegmentId;
  }

  const [updated] = await db
    .update(brands)
    .set(setValues)
    .where(eq(brands.id, brandId))
    .returning({
      id: brands.id,
      slug: brands.slug,
      name: brands.name,
      popularityScore: brands.popularityScore,
      priceSegmentId: brands.priceSegmentId,
    });

  return updated;
}
