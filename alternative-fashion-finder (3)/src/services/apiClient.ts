import { authFetch, optionalAuthFetch } from '../lib/firebase.ts';
import type {
  AdminBrandItemDTO,
  AdminOverviewDTO,
  AdminProductItemDTO,
  AdminRegularUserDTO,
  AestheticDTO,
  BrandSummaryDTO,
  BudgetOptionSlug,
  ClothingAnalysisResult,
  CreateAdminBrandPayload,
  PaginatedResponseDTO,
  PriceSegmentDTO,
  SearchResponseDTO,
  UserSettingsDTO,
} from '../types/fashion.ts';

export interface CatalogResponse {
  brands: BrandSummaryDTO[];
  aesthetics: AestheticDTO[];
  priceSegments: PriceSegmentDTO[];
}

export interface PhotoSearchApiResponse {
  recognized: boolean;
  analysis: ClothingAnalysisResult;
  searchResult?: SearchResponseDTO;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export async function fetchCatalog(): Promise<CatalogResponse> {
  const response = await fetch('/api/catalog');
  return parseJsonOrThrow<CatalogResponse>(response);
}

export async function searchByBrandApi(
  brandQuery: string,
  budget: BudgetOptionSlug,
): Promise<SearchResponseDTO> {
  const response = await optionalAuthFetch('/api/search/brand', {
    method: 'POST',
    body: JSON.stringify({ brandQuery, budget }),
  });
  return parseJsonOrThrow<SearchResponseDTO>(response);
}

export async function searchByPhotoApi(
  imageBase64: string,
  mimeType: string,
  budget: BudgetOptionSlug,
  excludedBrand?: string,
): Promise<PhotoSearchApiResponse> {
  const response = await optionalAuthFetch('/api/search/photo', {
    method: 'POST',
    body: JSON.stringify({
      imageBase64,
      mimeType,
      budget,
      ...(excludedBrand ? { excludedBrand } : {}),
    }),
  });
  return parseJsonOrThrow<PhotoSearchApiResponse>(response);
}

export async function searchManualApi(params: {
  clothingType: string;
  fashionAesthetic: string;
  material: string;
  mainColors: string[];
  styleCharacteristics: string[];
  budget: BudgetOptionSlug;
}): Promise<SearchResponseDTO> {
  const response = await optionalAuthFetch('/api/search/manual', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<SearchResponseDTO>(response);
}

export async function fetchSavedBrandIds(): Promise<number[]> {
  const response = await authFetch('/api/saved-brands');
  const data = await parseJsonOrThrow<{ savedBrandIds: number[] }>(response);
  return data.savedBrandIds;
}

export async function toggleSavedBrandApi(
  brandId: number,
): Promise<{ saved: boolean; savedBrandIds: number[] }> {
  const response = await authFetch('/api/saved-brands/toggle', {
    method: 'POST',
    body: JSON.stringify({ brandId }),
  });
  return parseJsonOrThrow<{ saved: boolean; savedBrandIds: number[] }>(response);
}

export async function fetchUserSettingsApi(): Promise<UserSettingsDTO> {
  const response = await authFetch('/api/me/settings');
  return parseJsonOrThrow<UserSettingsDTO>(response);
}

export async function updateUserSettingsApi(updates: {
  defaultBudgetSlug?: BudgetOptionSlug;
  maxPopularityScore?: number;
}): Promise<UserSettingsDTO> {
  const response = await authFetch('/api/me/settings', {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return parseJsonOrThrow<UserSettingsDTO>(response);
}

export async function fetchAdminOverviewApi(): Promise<AdminOverviewDTO> {
  const response = await authFetch('/api/admin/overview');
  return parseJsonOrThrow<AdminOverviewDTO>(response);
}

export async function fetchAdminUsersApi(): Promise<{ users: AdminRegularUserDTO[] }> {
  const response = await authFetch('/api/admin/users');
  return parseJsonOrThrow<{ users: AdminRegularUserDTO[] }>(response);
}

export async function fetchAdminBrandsApi(params: {
  search?: string;
  priceSegmentId?: number;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponseDTO<AdminBrandItemDTO>> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.priceSegmentId) qs.set('priceSegmentId', String(params.priceSegmentId));
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  const response = await authFetch(`/api/admin/brands?${qs.toString()}`);
  return parseJsonOrThrow<PaginatedResponseDTO<AdminBrandItemDTO>>(response);
}

export async function fetchAdminProductsApi(params: {
  missingImageOnly?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponseDTO<AdminProductItemDTO>> {
  const qs = new URLSearchParams();
  if (params.missingImageOnly) qs.set('missingImageOnly', 'true');
  if (params.search?.trim()) qs.set('search', params.search.trim());
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  const response = await authFetch(`/api/admin/products?${qs.toString()}`);
  return parseJsonOrThrow<PaginatedResponseDTO<AdminProductItemDTO>>(response);
}

export async function adminCreateBrandApi(
  payload: CreateAdminBrandPayload,
): Promise<{ brand: BrandSummaryDTO }> {
  const response = await authFetch('/api/admin/brands', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ brand: BrandSummaryDTO }>(response);
}

export async function adminUpdateProductApi(
  productId: number,
  updates: { imageUrl?: string | null; priceUsd?: number },
): Promise<{ product: AdminProductItemDTO }> {
  const response = await authFetch(`/api/admin/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return parseJsonOrThrow<{ product: AdminProductItemDTO }>(response);
}

export async function adminUpdateBrandApi(
  brandId: number,
  updates: { popularityScore?: number; priceSegmentId?: number },
): Promise<{
  brand: {
    id: number;
    slug: string;
    name: string;
    popularityScore: number;
    priceSegmentId: number;
  };
}> {
  const response = await authFetch(`/api/admin/brands/${brandId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return parseJsonOrThrow(response);
}
