import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  AdminConflictError,
  AdminNotFoundError,
  AdminValidationError,
  createBrandAsAdmin,
  getAdminOverview,
  listAdminBrandsPaginated,
  listAdminProductsPaginated,
  listAdminRegularUsers,
  updateProductAsAdmin,
} from './src/db/admin.ts';
import {
  deleteSavedBrandForUid,
  getOrCreateUser,
  getSavedBrandIdsForUid,
  getUserSettingsByUid,
  toggleSavedBrandForUid,
  updateBrandAsAdmin,
  updateUserSettingsByUid,
} from './src/db/users.ts';
import {
  createOptionalAuth,
  createRequireAuth,
  requireAdmin,
  type AuthRequest,
  type VerifyIdTokenFn,
} from './src/middleware/auth.ts';
import { analyzeClothingImage } from './src/services/aiImageAnalysis.ts';
import {
  getCatalogData,
  searchAlternativesByBrand,
  searchAlternativesByCharacteristics,
} from './src/services/alternativeSearch.ts';
import type {
  BudgetOptionSlug,
  ClothingAnalysisResult,
  CreateAdminBrandPayload,
} from './src/types/fashion.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_BUDGETS = new Set<BudgetOptionSlug>([
  'cheaper',
  'budget',
  'accessible',
  'mid-range',
  'contemporary',
  'all',
]);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const MAX_BRAND_QUERY_LENGTH = 100;
const MAX_FIELD_LENGTH = 80;
const MAX_COLOR_LENGTH = 40;
const MAX_COLORS_COUNT = 5;
const MAX_CHARACTERISTIC_LENGTH = 50;
const MAX_CHARACTERISTICS_COUNT = 8;

const MIN_IMAGE_BYTES = 100;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded binary limit
const PHOTO_RATE_WINDOW_MS = 60_000;
const PHOTO_RATE_MAX_REQUESTS = 15;

function parseBudget(input: unknown, fallback: BudgetOptionSlug): BudgetOptionSlug {
  if (typeof input === 'string' && ALLOWED_BUDGETS.has(input as BudgetOptionSlug)) {
    return input as BudgetOptionSlug;
  }
  return fallback;
}

function createPhotoRateLimiter() {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();

    if (hits.size > 500) {
      for (const [key, entry] of hits.entries()) {
        if (entry.resetAt <= now) {
          hits.delete(key);
        }
      }
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const current = hits.get(clientIp);

    if (!current || current.resetAt <= now) {
      hits.set(clientIp, { count: 1, resetAt: now + PHOTO_RATE_WINDOW_MS });
      res.setHeader('X-RateLimit-Limit', String(PHOTO_RATE_MAX_REQUESTS));
      res.setHeader('X-RateLimit-Remaining', String(PHOTO_RATE_MAX_REQUESTS - 1));
      next();
      return;
    }

    if (current.count >= PHOTO_RATE_MAX_REQUESTS) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(PHOTO_RATE_MAX_REQUESTS));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error: `Rate limit reached for photo analysis. Please wait ${retryAfterSec}s before trying again.`,
      });
      return;
    }

    current.count += 1;
    res.setHeader('X-RateLimit-Limit', String(PHOTO_RATE_MAX_REQUESTS));
    res.setHeader('X-RateLimit-Remaining', String(PHOTO_RATE_MAX_REQUESTS - current.count));
    next();
  };
}

function hasValidImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.byteLength < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function validateAndDecodeBase64Image(
  rawBase64: string,
  declaredMimeType: string,
): { ok: true; cleanBase64: string } | { ok: false; error: string } {
  let payload = rawBase64.trim();

  if (payload.startsWith('data:')) {
    const commaIdx = payload.indexOf(',');
    if (commaIdx === -1) {
      return { ok: false, error: 'Malformed image data URL.' };
    }
    const header = payload.slice(0, commaIdx).toLowerCase();
    const match = /^data:(image\/(?:jpeg|png|webp));base64$/.exec(header);
    if (!match) {
      return {
        ok: false,
        error: 'Unsupported image data URL format. Use JPEG, PNG, or WebP base64.',
      };
    }
    if (match[1] !== declaredMimeType) {
      return {
        ok: false,
        error: 'Image MIME type does not match the encoded data header.',
      };
    }
    payload = payload.slice(commaIdx + 1);
  }

  const cleanBase64 = payload.replace(/\s+/g, '');
  if (
    !cleanBase64 ||
    cleanBase64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)
  ) {
    return { ok: false, error: 'Invalid Base64 image encoding.' };
  }

  const decoded = Buffer.from(cleanBase64, 'base64');
  if (decoded.byteLength < MIN_IMAGE_BYTES) {
    return { ok: false, error: 'Uploaded image data appears empty or incomplete.' };
  }
  if (decoded.byteLength > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Decoded image exceeds the 8 MB server limit. Please resize or compress the photo.',
    };
  }
  if (!hasValidImageMagicBytes(decoded, declaredMimeType)) {
    return {
      ok: false,
      error: 'Uploaded image bytes do not match the declared JPEG, PNG, or WebP format.',
    };
  }

  return { ok: true, cleanBase64 };
}

function parseBoundedString(
  value: unknown,
  fieldLabel: string,
  maxLength: number,
  defaultValue = '',
): { ok: true; value: string } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: true, value: defaultValue };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `${fieldLabel} must be a text string.` };
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `${fieldLabel} must be ${maxLength} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed };
}

function parseBoundedStringArray(
  value: unknown,
  fieldLabel: string,
  maxItems: number,
  maxItemLength: number,
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(value)) {
    return { ok: false, error: `${fieldLabel} must be an array of text values.` };
  }
  if (value.length > maxItems) {
    return {
      ok: false,
      error: `${fieldLabel} may include at most ${maxItems} items.`,
    };
  }
  const cleaned: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      return { ok: false, error: `All items in ${fieldLabel} must be text strings.` };
    }
    const trimmed = item.trim();
    if (trimmed.length > maxItemLength) {
      return {
        ok: false,
        error: `Each item in ${fieldLabel} must be ${maxItemLength} characters or fewer.`,
      };
    }
    if (trimmed.length > 0) {
      cleaned.push(trimmed);
    }
  }
  return { ok: true, value: cleaned };
}

function parseSettingsPatch(
  body: Record<string, unknown> | undefined,
):
  | { ok: true; updates: { defaultBudgetSlug?: BudgetOptionSlug; maxPopularityScore?: number } }
  | { ok: false; error: string } {
  const updates: { defaultBudgetSlug?: BudgetOptionSlug; maxPopularityScore?: number } = {};

  if (body?.defaultBudgetSlug !== undefined) {
    if (
      typeof body.defaultBudgetSlug !== 'string' ||
      !ALLOWED_BUDGETS.has(body.defaultBudgetSlug as BudgetOptionSlug)
    ) {
      return { ok: false, error: 'Invalid defaultBudgetSlug value.' };
    }
    updates.defaultBudgetSlug = body.defaultBudgetSlug as BudgetOptionSlug;
  }

  if (body?.maxPopularityScore !== undefined) {
    const score = Number(body.maxPopularityScore);
    if (!Number.isInteger(score) || score < 0 || score > 100) {
      return {
        ok: false,
        error: 'maxPopularityScore must be a whole number between 0 and 100.',
      };
    }
    updates.maxPopularityScore = score;
  }

  if (updates.defaultBudgetSlug === undefined && updates.maxPopularityScore === undefined) {
    return {
      ok: false,
      error: 'Provide at least one setting to update (defaultBudgetSlug or maxPopularityScore).',
    };
  }

  return { ok: true, updates };
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImagePathOrUrl(raw: string): boolean {
  if (raw.startsWith('/')) {
    return !raw.startsWith('//') && !raw.includes('..') && !/[\s<>"'`]/.test(raw);
  }
  return isSafeHttpUrl(raw);
}

function parseCreateBrandBody(
  body: Record<string, unknown> | undefined,
): { ok: true; payload: CreateAdminBrandPayload } | { ok: false; error: string } {
  const nameCheck = parseBoundedString(body?.name, 'Brand name', 80, '');
  if (!nameCheck.ok || !nameCheck.value) {
    return {
      ok: false,
      error: nameCheck.ok ? 'Brand name is required.' : nameCheck.error,
    };
  }

  const originCheck = parseBoundedString(body?.originCountry, 'Origin country', 60, '');
  if (!originCheck.ok || !originCheck.value) {
    return {
      ok: false,
      error: originCheck.ok ? 'Origin country is required.' : originCheck.error,
    };
  }

  const maxYear = new Date().getUTCFullYear() + 1;
  const foundedYear = Number(body?.foundedYear);
  if (!Number.isInteger(foundedYear) || foundedYear < 1850 || foundedYear > maxYear) {
    return {
      ok: false,
      error: `foundedYear must be a whole year between 1850 and ${maxYear}.`,
    };
  }

  const descCheck = parseBoundedString(body?.description, 'Description', 1000, '');
  if (!descCheck.ok || !descCheck.value) {
    return {
      ok: false,
      error: descCheck.ok ? 'Description is required.' : descCheck.error,
    };
  }

  const aestheticCheck = parseBoundedString(
    body?.primaryAesthetic,
    'Primary aesthetic',
    80,
    '',
  );
  if (!aestheticCheck.ok || !aestheticCheck.value) {
    return {
      ok: false,
      error: aestheticCheck.ok ? 'Primary aesthetic is required.' : aestheticCheck.error,
    };
  }

  const priceSegmentId = Number(body?.priceSegmentId);
  if (!Number.isInteger(priceSegmentId) || priceSegmentId <= 0) {
    return { ok: false, error: 'priceSegmentId must be a valid price segment.' };
  }

  const popularityScore = Number(body?.popularityScore);
  if (!Number.isInteger(popularityScore) || popularityScore < 0 || popularityScore > 100) {
    return {
      ok: false,
      error: 'popularityScore must be a whole number between 0 and 100.',
    };
  }

  const slugCheck = parseBoundedString(body?.slug, 'Slug', 90, '');
  if (!slugCheck.ok) return slugCheck;
  if (slugCheck.value && !/^[a-z0-9-]+$/i.test(slugCheck.value)) {
    return { ok: false, error: 'Slug may only contain letters, numbers, and hyphens.' };
  }

  const monogramCheck = parseBoundedString(body?.monogram, 'Monogram', 4, '');
  if (!monogramCheck.ok) return monogramCheck;

  const websiteCheck = parseBoundedString(body?.websiteUrl, 'Website URL', 300, '');
  if (!websiteCheck.ok) return websiteCheck;
  if (websiteCheck.value && !isSafeHttpUrl(websiteCheck.value)) {
    return {
      ok: false,
      error: 'Website URL must start with https:// or http://.',
    };
  }

  const imageCheck = parseBoundedString(body?.imageUrl, 'Image URL', 400, '');
  if (!imageCheck.ok) return imageCheck;
  if (imageCheck.value && !isSafeImagePathOrUrl(imageCheck.value)) {
    return {
      ok: false,
      error: 'Image URL must be a valid http(s) URL or local asset path.',
    };
  }

  const materialsCheck = parseBoundedStringArray(
    body?.signatureMaterials,
    'Signature materials',
    8,
    40,
  );
  if (!materialsCheck.ok) return materialsCheck;

  const charsCheck = parseBoundedStringArray(
    body?.keyCharacteristics,
    'Key characteristics',
    10,
    50,
  );
  if (!charsCheck.ok) return charsCheck;

  const aestheticSlugsCheck = parseBoundedStringArray(
    body?.aestheticSlugs,
    'Aesthetic slugs',
    8,
    80,
  );
  if (!aestheticSlugsCheck.ok) return aestheticSlugsCheck;

  let aestheticIds: number[] | undefined;
  if (body?.aestheticIds !== undefined && body?.aestheticIds !== null) {
    if (!Array.isArray(body.aestheticIds) || body.aestheticIds.length > 8) {
      return { ok: false, error: 'aestheticIds must be an array of up to 8 IDs.' };
    }
    aestheticIds = [];
    for (const rawId of body.aestheticIds) {
      const id = Number(rawId);
      if (!Number.isInteger(id) || id <= 0) {
        return { ok: false, error: 'All aestheticIds must be positive integers.' };
      }
      aestheticIds.push(id);
    }
  }

  return {
    ok: true,
    payload: {
      name: nameCheck.value,
      slug: slugCheck.value || undefined,
      originCountry: originCheck.value,
      foundedYear,
      description: descCheck.value,
      primaryAesthetic: aestheticCheck.value,
      priceSegmentId,
      popularityScore,
      monogram: monogramCheck.value || undefined,
      websiteUrl: websiteCheck.value || undefined,
      imageUrl: imageCheck.value || undefined,
      signatureMaterials: materialsCheck.value,
      keyCharacteristics: charsCheck.value,
      aestheticSlugs: aestheticSlugsCheck.value,
      aestheticIds,
    },
  };
}

function isOwnerMatch(requestedUserId: string, dbUser: { id: number; uid: string }): boolean {
  const trimmed = requestedUserId.trim();
  return trimmed.length > 0 && (trimmed === String(dbUser.id) || trimmed === dbUser.uid);
}

async function resolveOptionalUserPreferences(
  req: AuthRequest,
): Promise<{ maxPopularityScore?: number; defaultBudgetSlug?: BudgetOptionSlug }> {
  if (!req.user?.uid) return {};
  try {
    const settings = await getUserSettingsByUid(req.user.uid, req.user.email ?? '');
    return {
      maxPopularityScore: settings.maxPopularityScore,
      defaultBudgetSlug: settings.defaultBudgetSlug,
    };
  } catch (error) {
    console.error('Failed to resolve user search preferences:', error);
    return {};
  }
}

export interface CreateApiAppOptions {
  verifyIdToken?: VerifyIdTokenFn;
}

export function createApiApp(options: CreateApiAppOptions = {}): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  const requireAuth = createRequireAuth(options.verifyIdToken);
  const optionalAuth = createOptionalAuth(options.verifyIdToken);
  const photoRateLimiter = createPhotoRateLimiter();

  // Photo Search -> scoped 12 MB JSON body limit + per-IP rate limiting + optional user preferences
  app.post(
    '/api/search/photo',
    photoRateLimiter,
    express.json({ limit: '12mb' }),
    optionalAuth,
    async (req: AuthRequest, res) => {
      try {
        const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
        const mimeType =
          typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
        const userPrefs = await resolveOptionalUserPreferences(req);
        const budgetFallback: BudgetOptionSlug =
          userPrefs.defaultBudgetSlug && userPrefs.defaultBudgetSlug !== 'cheaper'
            ? userPrefs.defaultBudgetSlug
            : 'mid-range';
        const budget = parseBudget(req.body?.budget, budgetFallback);
        const excludedCheck = parseBoundedString(
          req.body?.excludedBrand,
          'Excluded brand',
          MAX_BRAND_QUERY_LENGTH,
          '',
        );
        if (!excludedCheck.ok) {
          res.status(400).json({ error: excludedCheck.error });
          return;
        }

        if (!rawBase64 || !ALLOWED_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            error: 'Please upload a valid JPEG, PNG, or WebP garment photograph.',
          });
          return;
        }

        const imageCheck = validateAndDecodeBase64Image(rawBase64, mimeType);
        if (!imageCheck.ok) {
          res.status(400).json({ error: imageCheck.error });
          return;
        }

        const analysis = await analyzeClothingImage(imageCheck.cleanBase64, mimeType);
        if (!analysis.recognized) {
          res.json({
            recognized: false,
            analysis,
          });
          return;
        }

        const searchResult = await searchAlternativesByCharacteristics(
          analysis,
          budget,
          'photo',
          excludedCheck.value || undefined,
          userPrefs.maxPopularityScore,
        );
        res.json({
          recognized: true,
          analysis,
          searchResult,
        });
      } catch (error) {
        console.error('Photo analysis error:', error);
        const message =
          error instanceof Error && error.message.includes('GEMINI_API_KEY')
            ? 'Visual recognition service is not configured.'
            : 'Unable to analyze the image right now. Please try another photo or use manual search.';
        res.status(502).json({ error: message });
      }
    },
  );

  // Tighter 64 KB JSON limit for all non-photo routes
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public catalog (Brands, Aesthetics, Price Segments) from PostgreSQL
  app.get('/api/catalog', async (_req, res) => {
    try {
      const data = await getCatalogData();
      res.json(data);
    } catch (error) {
      console.error('Failed to load catalog:', error);
      res.status(500).json({ error: 'Unable to load brand directory right now.' });
    }
  });

  // Brand Search -> Alternative Search Module (+ optional per-user popularity cap)
  app.post('/api/search/brand', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const brandCheck = parseBoundedString(
        req.body?.brandQuery,
        'Brand query',
        MAX_BRAND_QUERY_LENGTH,
        '',
      );
      if (!brandCheck.ok) {
        res.status(400).json({ error: brandCheck.error });
        return;
      }

      const userPrefs = await resolveOptionalUserPreferences(req);
      const budget = parseBudget(req.body?.budget, userPrefs.defaultBudgetSlug ?? 'cheaper');
      const result = await searchAlternativesByBrand(
        brandCheck.value,
        budget,
        userPrefs.maxPopularityScore,
      );
      res.json(result);
    } catch (error) {
      console.error('Brand search failed:', error);
      res.status(500).json({ error: 'Brand search failed. Please try again.' });
    }
  });

  // Manual Characteristic Search Fallback -> Alternative Search Module (+ optional per-user popularity cap)
  app.post('/api/search/manual', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const typeCheck = parseBoundedString(
        req.body?.clothingType,
        'Clothing type',
        MAX_FIELD_LENGTH,
        '',
      );
      if (!typeCheck.ok) {
        res.status(400).json({ error: typeCheck.error });
        return;
      }

      const aestheticCheck = parseBoundedString(
        req.body?.fashionAesthetic,
        'Fashion aesthetic',
        MAX_FIELD_LENGTH,
        'Scandinavian Minimalism',
      );
      if (!aestheticCheck.ok) {
        res.status(400).json({ error: aestheticCheck.error });
        return;
      }

      const materialCheck = parseBoundedString(
        req.body?.material,
        'Material',
        MAX_FIELD_LENGTH,
        '',
      );
      if (!materialCheck.ok) {
        res.status(400).json({ error: materialCheck.error });
        return;
      }

      const colorsCheck = parseBoundedStringArray(
        req.body?.mainColors,
        'Main colors',
        MAX_COLORS_COUNT,
        MAX_COLOR_LENGTH,
      );
      if (!colorsCheck.ok) {
        res.status(400).json({ error: colorsCheck.error });
        return;
      }

      const charsCheck = parseBoundedStringArray(
        req.body?.styleCharacteristics,
        'Style characteristics',
        MAX_CHARACTERISTICS_COUNT,
        MAX_CHARACTERISTIC_LENGTH,
      );
      if (!charsCheck.ok) {
        res.status(400).json({ error: charsCheck.error });
        return;
      }

      if (!aestheticCheck.value && !typeCheck.value && charsCheck.value.length === 0) {
        res.status(400).json({
          error: 'Please select a fashion aesthetic, garment type, or style characteristic.',
        });
        return;
      }

      const userPrefs = await resolveOptionalUserPreferences(req);
      const budgetFallback: BudgetOptionSlug =
        userPrefs.defaultBudgetSlug && userPrefs.defaultBudgetSlug !== 'cheaper'
          ? userPrefs.defaultBudgetSlug
          : 'mid-range';
      const budget = parseBudget(req.body?.budget, budgetFallback);

      const manualAnalysis: ClothingAnalysisResult = {
        recognized: true,
        rejectionReason: '',
        clothingType: typeCheck.value,
        mainColors: colorsCheck.value,
        material: materialCheck.value,
        fashionAesthetic: aestheticCheck.value,
        styleCharacteristics: charsCheck.value,
        confidenceNote: 'Manual garment and aesthetic profile selected.',
      };

      const result = await searchAlternativesByCharacteristics(
        manualAnalysis,
        budget,
        'manual',
        undefined,
        userPrefs.maxPopularityScore,
      );
      res.json(result);
    } catch (error) {
      console.error('Manual search failed:', error);
      res.status(500).json({ error: 'Manual aesthetic search failed. Please try again.' });
    }
  });

  // Authenticated User Settings (strictly scoped to req.user.uid)
  app.get('/api/me/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const settings = await getUserSettingsByUid(req.user!.uid, req.user!.email ?? '');
      res.json(settings);
    } catch (error) {
      console.error('Failed to load user settings:', error);
      res.status(500).json({ error: 'Failed to load account settings.' });
    }
  });

  app.patch('/api/me/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = parseSettingsPatch(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const updated = await updateUserSettingsByUid(
        req.user!.uid,
        req.user!.email ?? '',
        parsed.updates,
      );
      res.json(updated);
    } catch (error) {
      console.error('Failed to update user settings:', error);
      res.status(500).json({ error: 'Failed to save account settings.' });
    }
  });

  // Explicit user-scoped routes with strict ownership verification (403 on mismatch)
  app.get('/api/users/:userId/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      if (!isOwnerMatch(String(req.params.userId ?? ''), dbUser)) {
        res.status(403).json({ error: 'Forbidden: You can only view your own settings.' });
        return;
      }
      res.json(dbUser);
    } catch (error) {
      console.error('Failed to load scoped user settings:', error);
      res.status(500).json({ error: 'Failed to load account settings.' });
    }
  });

  app.patch('/api/users/:userId/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      if (!isOwnerMatch(String(req.params.userId ?? ''), dbUser)) {
        res.status(403).json({ error: 'Forbidden: You can only update your own settings.' });
        return;
      }
      const parsed = parseSettingsPatch(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const updated = await updateUserSettingsByUid(
        req.user!.uid,
        req.user!.email ?? '',
        parsed.updates,
      );
      res.json(updated);
    } catch (error) {
      console.error('Failed to update scoped user settings:', error);
      res.status(500).json({ error: 'Failed to save account settings.' });
    }
  });

  app.get('/api/users/:userId/saved-brands', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      if (!isOwnerMatch(String(req.params.userId ?? ''), dbUser)) {
        res.status(403).json({ error: 'Forbidden: You can only view your own saved brands.' });
        return;
      }
      const savedBrandIds = await getSavedBrandIdsForUid(req.user!.uid);
      res.json({ savedBrandIds });
    } catch (error) {
      console.error('Failed to load scoped saved brands:', error);
      res.status(500).json({ error: 'Failed to load your saved brands.' });
    }
  });

  app.delete(
    '/api/users/:userId/saved-brands/:brandId',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        if (!isOwnerMatch(String(req.params.userId ?? ''), dbUser)) {
          res.status(403).json({ error: 'Forbidden: You can only modify your own saved brands.' });
          return;
        }
        const brandId = Number(req.params.brandId);
        if (!Number.isInteger(brandId) || brandId <= 0) {
          res.status(400).json({ error: 'Invalid brand identifier.' });
          return;
        }
        const result = await deleteSavedBrandForUid(
          req.user!.uid,
          req.user!.email ?? '',
          brandId,
        );
        res.json(result);
      } catch (error) {
        console.error('Failed to delete scoped saved brand:', error);
        res.status(500).json({ error: 'Could not remove saved brand.' });
      }
    },
  );

  // Protected User Saved Atelier Routes (Firebase Auth + PostgreSQL)
  app.get('/api/saved-brands', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email);
      const savedBrandIds = await getSavedBrandIdsForUid(uid);
      res.json({ savedBrandIds });
    } catch (error) {
      console.error('Failed to fetch saved brands:', error);
      res.status(500).json({ error: 'Failed to load your saved brands.' });
    }
  });

  app.post('/api/saved-brands/toggle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const brandId = Number(req.body?.brandId);

      if (!Number.isInteger(brandId) || brandId <= 0) {
        res.status(400).json({ error: 'Invalid brand identifier.' });
        return;
      }

      const result = await toggleSavedBrandForUid(uid, email, brandId);
      res.json(result);
    } catch (error) {
      console.error('Failed to toggle saved brand:', error);
      if (error instanceof Error && error.message === 'Brand not found.') {
        res.status(404).json({ error: 'Brand not found.' });
        return;
      }
      res.status(500).json({ error: 'Could not update saved brand.' });
    }
  });

  // Admin-only Workspace Endpoints (strictly protected by requireAuth + requireAdmin -> 403 for non-admin)
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const overview = await getAdminOverview();
      res.json(overview);
    } catch (error) {
      console.error('Failed to load admin overview:', error);
      res.status(500).json({ error: 'Failed to load admin overview metrics.' });
    }
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const userList = await listAdminRegularUsers();
      res.json({ users: userList });
    } catch (error) {
      console.error('Failed to load admin user list:', error);
      res.status(500).json({ error: 'Failed to load registered users.' });
    }
  });

  app.get('/api/admin/brands', requireAuth, requireAdmin, async (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';
      const rawSeg = typeof req.query.priceSegmentId === 'string' ? req.query.priceSegmentId.trim() : '';
      let priceSegmentId: number | undefined;
      if (rawSeg !== '') {
        const parsedSeg = Number(rawSeg);
        if (!Number.isInteger(parsedSeg) || parsedSeg <= 0) {
          res.status(400).json({ error: 'Invalid priceSegmentId filter.' });
          return;
        }
        priceSegmentId = parsedSeg;
      }
      const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit ?? '20'), 10) || 20));

      const data = await listAdminBrandsPaginated({
        search,
        priceSegmentId,
        page,
        limit,
      });
      res.json(data);
    } catch (error) {
      console.error('Failed to load paginated admin brands:', error);
      res.status(500).json({ error: 'Failed to load catalog brands.' });
    }
  });

  app.post('/api/admin/brands', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const parsed = parseCreateBrandBody(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const createdBrand = await createBrandAsAdmin(parsed.payload);
      res.status(201).json({ brand: createdBrand });
    } catch (error) {
      console.error('Admin brand creation failed:', error);
      if (error instanceof AdminValidationError) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error instanceof AdminConflictError) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Failed to create brand.' });
    }
  });

  // Admin-only Catalog Management Route (403 for non-admin accounts)
  app.patch(
    '/api/admin/brands/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const brandId = Number(req.params.id);
        if (!Number.isInteger(brandId) || brandId <= 0) {
          res.status(400).json({ error: 'Invalid brand identifier.' });
          return;
        }

        const updates: { popularityScore?: number; priceSegmentId?: number } = {};

        if (req.body?.popularityScore !== undefined) {
          const score = Number(req.body.popularityScore);
          if (!Number.isInteger(score) || score < 0 || score > 100) {
            res.status(400).json({
              error: 'popularityScore must be a whole number between 0 and 100.',
            });
            return;
          }
          updates.popularityScore = score;
        }

        if (req.body?.priceSegmentId !== undefined) {
          const segmentId = Number(req.body.priceSegmentId);
          if (!Number.isInteger(segmentId) || segmentId <= 0) {
            res.status(400).json({ error: 'Invalid priceSegmentId value.' });
            return;
          }
          updates.priceSegmentId = segmentId;
        }

        if (updates.popularityScore === undefined && updates.priceSegmentId === undefined) {
          res.status(400).json({
            error: 'Provide popularityScore and/or priceSegmentId to update.',
          });
          return;
        }

        const updatedBrand = await updateBrandAsAdmin(brandId, updates);
        res.json({ brand: updatedBrand });
      } catch (error) {
        console.error('Admin brand update failed:', error);
        if (error instanceof Error && error.message === 'Brand not found.') {
          res.status(404).json({ error: 'Brand not found.' });
          return;
        }
        if (error instanceof Error && error.message === 'Price segment not found.') {
          res.status(400).json({ error: 'Selected price segment does not exist.' });
          return;
        }
        res.status(500).json({ error: 'Failed to update brand metadata.' });
      }
    },
  );

  app.get('/api/admin/products', requireAuth, requireAdmin, async (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';
      const rawMissing = String(req.query.missingImageOnly ?? '').toLowerCase();
      const missingImageOnly = rawMissing === 'true' || rawMissing === '1';
      const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit ?? '20'), 10) || 20));

      const data = await listAdminProductsPaginated({
        missingImageOnly,
        search,
        page,
        limit,
      });
      res.json(data);
    } catch (error) {
      console.error('Failed to load paginated admin products:', error);
      res.status(500).json({ error: 'Failed to load catalog products.' });
    }
  });

  app.patch('/api/admin/products/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: 'Invalid product identifier.' });
        return;
      }

      const updates: { imageUrl?: string | null; priceUsd?: number } = {};

      if (req.body?.imageUrl !== undefined) {
        if (req.body.imageUrl === null) {
          updates.imageUrl = null;
        } else if (typeof req.body.imageUrl === 'string') {
          const trimmed = req.body.imageUrl.trim();
          if (trimmed.length > 400) {
            res.status(400).json({ error: 'Image URL must be 400 characters or fewer.' });
            return;
          }
          if (trimmed === '') {
            updates.imageUrl = null;
          } else if (!isSafeImagePathOrUrl(trimmed)) {
            res.status(400).json({
              error: 'Image URL must be a valid http(s) URL or local asset path.',
            });
            return;
          } else {
            updates.imageUrl = trimmed;
          }
        } else {
          res.status(400).json({ error: 'imageUrl must be a string or null.' });
          return;
        }
      }

      if (req.body?.priceUsd !== undefined) {
        const price = Number(req.body.priceUsd);
        if (!Number.isInteger(price) || price < 1 || price > 50000) {
          res.status(400).json({
            error: 'priceUsd must be a whole number between 1 and 50000.',
          });
          return;
        }
        updates.priceUsd = price;
      }

      if (updates.imageUrl === undefined && updates.priceUsd === undefined) {
        res.status(400).json({ error: 'Provide imageUrl and/or priceUsd to update.' });
        return;
      }

      const product = await updateProductAsAdmin(productId, updates);
      res.json({ product });
    } catch (error) {
      console.error('Admin product update failed:', error);
      if (error instanceof AdminNotFoundError) {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Failed to update product.' });
    }
  });

  // JSON parsing & payload-limit error handler for API routes
  app.use(
    '/api',
    (
      err: { type?: string; status?: number; message?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          error: 'Request payload exceeds the maximum allowed size.',
        });
        return;
      }
      if (err instanceof SyntaxError || err?.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Malformed JSON request body.' });
        return;
      }
      next(err);
    },
  );

  return app;
}

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env['PORT'] ?? 3000);

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Alternative Fashion Finder server running on http://0.0.0.0:${PORT}`);
  });
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntryPoint) {
  startServer();
}
