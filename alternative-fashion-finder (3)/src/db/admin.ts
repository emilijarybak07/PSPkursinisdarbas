import { and, asc, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import type {
  AdminBrandItemDTO,
  AdminOverviewDTO,
  AdminProductItemDTO,
  AdminRegularUserDTO,
  BrandSummaryDTO,
  CreateAdminBrandPayload,
  PaginatedResponseDTO,
} from '../types/fashion.ts';
import { db } from './index.ts';
import {
  aesthetics,
  brandAesthetics,
  brands,
  priceSegments,
  products,
  savedBrands,
  users,
} from './schema.ts';

const DEFAULT_FALLBACK_IMAGE =
  '/src/assets/images/hero_streetwear_editorial_1797332788316.jpg';

export class AdminConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminConflictError';
  }
}

export class AdminValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminValidationError';
  }
}

export class AdminNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminNotFoundError';
  }
}

export function generateBrandSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateDefaultMonogram(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.slice(0, 4);
  }
  const compact = words[0] ?? 'AF';
  return compact.slice(0, 3);
}

export async function getAdminOverview(): Promise<AdminOverviewDTO> {
  const cutoff30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    [brandCountRow],
    [productStatsRow],
    [userStatsRow],
    [savedCountRow],
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(brands),
    db
      .select({
        total: sql<number>`count(*)::int`,
        verified: sql<number>`count(*) filter (where ${products.imageUrl} is not null and length(trim(${products.imageUrl})) > 0)::int`,
        missing: sql<number>`count(*) filter (where ${products.imageUrl} is null or length(trim(${products.imageUrl})) = 0)::int`,
      })
      .from(products),
    db
      .select({
        total: sql<number>`count(*)::int`,
        active30d: sql<number>`count(*) filter (where ${users.lastActiveAt} is not null and ${users.lastActiveAt} >= ${cutoff30d})::int`,
        inactive30d: sql<number>`count(*) filter (where ${users.lastActiveAt} is null or ${users.lastActiveAt} < ${cutoff30d})::int`,
      })
      .from(users)
      .where(eq(users.role, 'user')),
    db.select({ count: sql<number>`count(*)::int` }).from(savedBrands),
  ]);

  return {
    totalBrands: Number(brandCountRow?.count ?? 0),
    totalProducts: Number(productStatsRow?.total ?? 0),
    verifiedImages: Number(productStatsRow?.verified ?? 0),
    missingImages: Number(productStatsRow?.missing ?? 0),
    totalUsers: Number(userStatsRow?.total ?? 0),
    activeUsers30d: Number(userStatsRow?.active30d ?? 0),
    inactiveUsers30d: Number(userStatsRow?.inactive30d ?? 0),
    totalSavedEntries: Number(savedCountRow?.count ?? 0),
  };
}

export async function listAdminRegularUsers(): Promise<AdminRegularUserDTO[]> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      createdAt: users.createdAt,
      lastActiveAt: users.lastActiveAt,
      savedCount: sql<number>`count(${savedBrands.id})::int`,
    })
    .from(users)
    .leftJoin(savedBrands, eq(savedBrands.userId, users.id))
    .where(eq(users.role, 'user'))
    .groupBy(users.id)
    .orderBy(desc(users.lastActiveAt), desc(users.createdAt), asc(users.id));

  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    lastActiveAt: row.lastActiveAt ? row.lastActiveAt.toISOString() : null,
    savedCount: Number(row.savedCount ?? 0),
  }));
}

export async function listAdminBrandsPaginated(params: {
  search?: string;
  priceSegmentId?: number;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponseDTO<AdminBrandItemDTO>> {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [];
  const trimmedSearch = params.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    const searchCond = or(
      ilike(brands.name, pattern),
      ilike(brands.primaryAesthetic, pattern),
      ilike(brands.originCountry, pattern),
      ilike(brands.slug, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }
  if (params.priceSegmentId !== undefined) {
    conditions.push(eq(brands.priceSegmentId, params.priceSegmentId));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [[countRow], rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(brands)
      .where(whereClause),
    db
      .select({
        id: brands.id,
        slug: brands.slug,
        name: brands.name,
        originCountry: brands.originCountry,
        foundedYear: brands.foundedYear,
        primaryAesthetic: brands.primaryAesthetic,
        priceSegmentId: brands.priceSegmentId,
        priceSegmentName: priceSegments.name,
        popularityScore: brands.popularityScore,
        productCount: sql<number>`count(${products.id})::int`,
      })
      .from(brands)
      .innerJoin(priceSegments, eq(brands.priceSegmentId, priceSegments.id))
      .leftJoin(products, eq(products.brandId, brands.id))
      .where(whereClause)
      .groupBy(brands.id, priceSegments.id)
      .orderBy(asc(brands.name), asc(brands.id))
      .limit(limit)
      .offset(offset),
  ]);

  return {
    items: rows.map((row) => ({
      ...row,
      productCount: Number(row.productCount ?? 0),
    })),
    total: Number(countRow?.count ?? 0),
    page,
    limit,
  };
}

export async function listAdminProductsPaginated(params: {
  missingImageOnly?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponseDTO<AdminProductItemDTO>> {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [];
  if (params.missingImageOnly) {
    const missingCond = or(
      isNull(products.imageUrl),
      sql`length(trim(${products.imageUrl})) = 0`,
    );
    if (missingCond) conditions.push(missingCond);
  }

  const trimmedSearch = params.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    const searchCond = or(
      ilike(products.name, pattern),
      ilike(products.clothingType, pattern),
      ilike(products.material, pattern),
      ilike(brands.name, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [[countRow], rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .innerJoin(brands, eq(products.brandId, brands.id))
      .where(whereClause),
    db
      .select({
        id: products.id,
        brandId: products.brandId,
        brandName: brands.name,
        name: products.name,
        clothingType: products.clothingType,
        material: products.material,
        priceUsd: products.priceUsd,
        imageUrl: products.imageUrl,
        silhouette: products.silhouette,
      })
      .from(products)
      .innerJoin(brands, eq(products.brandId, brands.id))
      .where(whereClause)
      .orderBy(asc(brands.name), asc(products.id))
      .limit(limit)
      .offset(offset),
  ]);

  return {
    items: rows,
    total: Number(countRow?.count ?? 0),
    page,
    limit,
  };
}

export async function updateProductAsAdmin(
  productId: number,
  updates: { imageUrl?: string | null; priceUsd?: number },
): Promise<AdminProductItemDTO> {
  const existing = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  if (existing.length === 0) {
    throw new AdminNotFoundError('Product not found.');
  }

  const setValues: { imageUrl?: string | null; priceUsd?: number } = {};
  if (updates.imageUrl !== undefined) {
    setValues.imageUrl = updates.imageUrl;
  }
  if (updates.priceUsd !== undefined) {
    setValues.priceUsd = updates.priceUsd;
  }

  const [updated] = await db
    .update(products)
    .set(setValues)
    .where(eq(products.id, productId))
    .returning();

  const [brandRow] = await db
    .select({ name: brands.name })
    .from(brands)
    .where(eq(brands.id, updated.brandId))
    .limit(1);

  return {
    id: updated.id,
    brandId: updated.brandId,
    brandName: brandRow?.name ?? 'Unknown',
    name: updated.name,
    clothingType: updated.clothingType,
    material: updated.material,
    priceUsd: updated.priceUsd,
    imageUrl: updated.imageUrl,
    silhouette: updated.silhouette,
  };
}

export async function createBrandAsAdmin(
  payload: CreateAdminBrandPayload,
): Promise<BrandSummaryDTO> {
  const trimmedName = payload.name.trim();
  const resolvedSlug = payload.slug?.trim()
    ? generateBrandSlug(payload.slug)
    : generateBrandSlug(trimmedName);

  if (!resolvedSlug) {
    throw new AdminValidationError('Brand name must contain alphanumeric characters.');
  }

  const [segment] = await db
    .select()
    .from(priceSegments)
    .where(eq(priceSegments.id, payload.priceSegmentId))
    .limit(1);

  if (!segment) {
    throw new AdminValidationError('Selected price segment does not exist.');
  }

  const existingDuplicate = await db
    .select({ id: brands.id })
    .from(brands)
    .where(
      or(
        eq(brands.slug, resolvedSlug),
        sql`lower(trim(${brands.name})) = lower(trim(${trimmedName}))`,
      ),
    )
    .limit(1);

  if (existingDuplicate.length > 0) {
    throw new AdminConflictError('A brand with this name or slug already exists.');
  }

  const allAesthetics = await db.select().from(aesthetics).orderBy(asc(aesthetics.id));
  const matchedAestheticMap = new Map<
    number,
    { id: number; slug: string; name: string; affinityWeight: number; visualImage: string }
  >();

  if (Array.isArray(payload.aestheticIds)) {
    for (const aesId of payload.aestheticIds) {
      const found = allAesthetics.find((a) => a.id === aesId);
      if (found) {
        matchedAestheticMap.set(found.id, {
          id: found.id,
          slug: found.slug,
          name: found.name,
          affinityWeight: matchedAestheticMap.size === 0 ? 95 : 80,
          visualImage: found.visualImage,
        });
      }
    }
  }

  if (Array.isArray(payload.aestheticSlugs)) {
    for (const rawSlug of payload.aestheticSlugs) {
      const slug = rawSlug.trim().toLowerCase();
      const found = allAesthetics.find((a) => a.slug.toLowerCase() === slug);
      if (found && !matchedAestheticMap.has(found.id)) {
        matchedAestheticMap.set(found.id, {
          id: found.id,
          slug: found.slug,
          name: found.name,
          affinityWeight: matchedAestheticMap.size === 0 ? 95 : 80,
          visualImage: found.visualImage,
        });
      }
    }
  }

  const normalizedPrimary = payload.primaryAesthetic.trim().toLowerCase();
  const primaryAesMatch =
    allAesthetics.find(
      (a) =>
        a.name.toLowerCase() === normalizedPrimary ||
        a.slug.toLowerCase() === normalizedPrimary,
    ) ??
    allAesthetics.find(
      (a) =>
        a.name.toLowerCase().includes(normalizedPrimary) ||
        normalizedPrimary.includes(a.name.toLowerCase()) ||
        a.keywords.some((kw) => normalizedPrimary.includes(kw.toLowerCase())),
    );

  if (primaryAesMatch && !matchedAestheticMap.has(primaryAesMatch.id)) {
    matchedAestheticMap.set(primaryAesMatch.id, {
      id: primaryAesMatch.id,
      slug: primaryAesMatch.slug,
      name: primaryAesMatch.name,
      affinityWeight: 95,
      visualImage: primaryAesMatch.visualImage,
    });
  }

  const resolvedMonogram =
    payload.monogram && payload.monogram.trim().length > 0
      ? payload.monogram.trim().toUpperCase().slice(0, 4)
      : generateDefaultMonogram(trimmedName);

  const resolvedImageUrl =
    payload.imageUrl && payload.imageUrl.trim().length > 0
      ? payload.imageUrl.trim()
      : primaryAesMatch?.visualImage || DEFAULT_FALLBACK_IMAGE;

  const resolvedWebsiteUrl =
    payload.websiteUrl && payload.websiteUrl.trim().length > 0
      ? payload.websiteUrl.trim()
      : `https://${resolvedSlug}.example.com`;

  const signatureMaterials =
    payload.signatureMaterials && payload.signatureMaterials.length > 0
      ? payload.signatureMaterials
      : ['Cotton', 'Technical Blend'];

  const keyCharacteristics =
    payload.keyCharacteristics && payload.keyCharacteristics.length > 0
      ? payload.keyCharacteristics
      : primaryAesMatch
        ? primaryAesMatch.keywords.slice(0, 4)
        : [payload.primaryAesthetic.trim()];

  const createdBrand = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(brands)
      .values({
        slug: resolvedSlug,
        name: trimmedName,
        originCountry: payload.originCountry.trim(),
        foundedYear: payload.foundedYear,
        description: payload.description.trim(),
        primaryAesthetic: payload.primaryAesthetic.trim(),
        priceSegmentId: payload.priceSegmentId,
        popularityScore: payload.popularityScore,
        monogram: resolvedMonogram,
        imageUrl: resolvedImageUrl,
        websiteUrl: resolvedWebsiteUrl,
        signatureMaterials,
        keyCharacteristics,
      })
      .returning();

    const links = Array.from(matchedAestheticMap.values());
    if (links.length > 0) {
      await tx.insert(brandAesthetics).values(
        links.map((link) => ({
          brandId: inserted.id,
          aestheticId: link.id,
          affinityWeight: link.affinityWeight,
        })),
      );
    }

    return inserted;
  });

  return {
    id: createdBrand.id,
    slug: createdBrand.slug,
    name: createdBrand.name,
    originCountry: createdBrand.originCountry,
    foundedYear: createdBrand.foundedYear,
    description: createdBrand.description,
    primaryAesthetic: createdBrand.primaryAesthetic,
    priceSegment: segment,
    popularityScore: createdBrand.popularityScore,
    monogram: createdBrand.monogram,
    imageUrl: createdBrand.imageUrl,
    websiteUrl: createdBrand.websiteUrl,
    signatureMaterials: createdBrand.signatureMaterials,
    keyCharacteristics: createdBrand.keyCharacteristics,
    aesthetics: Array.from(matchedAestheticMap.values())
      .map((a) => ({
        slug: a.slug,
        name: a.name,
        affinityWeight: a.affinityWeight,
      }))
      .sort((a, b) => b.affinityWeight - a.affinityWeight),
    products: [],
  };
}
