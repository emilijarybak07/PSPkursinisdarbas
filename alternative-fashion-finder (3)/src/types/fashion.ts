export type BudgetOptionSlug =
  | 'cheaper'
  | 'budget'
  | 'accessible'
  | 'mid-range'
  | 'contemporary'
  | 'all';

export interface PriceSegmentDTO {
  id: number;
  slug: string;
  name: string;
  tierRank: number;
  minPriceUsd: number;
  maxPriceUsd: number;
  description: string;
}

export interface AestheticDTO {
  id: number;
  slug: string;
  name: string;
  description: string;
  visualImage: string;
  keywords: string[];
}

export interface ProductDTO {
  id: number;
  brandId: number;
  name: string;
  clothingType: string;
  material: string;
  mainColors: string[];
  priceUsd: number;
  styleNotes: string;
  imageUrl: string | null;
  silhouette: string;
  details: string[];
  aestheticTags: string[];
}

export interface ProductMatchDTO extends ProductDTO {
  brandSlug: string;
  brandName: string;
  brandMonogram: string;
  brandOriginCountry: string;
  brandWebsiteUrl: string;
  brandPrimaryAesthetic: string;
  brandPopularityScore: number;
  priceSegment: PriceSegmentDTO;
  similarityScore: number;
  explanation: string;
  matchedAttributes: string[];
}

export interface BrandSummaryDTO {
  id: number;
  slug: string;
  name: string;
  originCountry: string;
  foundedYear: number;
  description: string;
  primaryAesthetic: string;
  priceSegment: PriceSegmentDTO;
  popularityScore: number;
  monogram: string;
  imageUrl: string;
  websiteUrl: string;
  signatureMaterials: string[];
  keyCharacteristics: string[];
  aesthetics: Array<{
    slug: string;
    name: string;
    affinityWeight: number;
  }>;
  products: ProductDTO[];
}

export interface AlternativeBrandMatchDTO extends BrandSummaryDTO {
  similarityScore: number;
  explanation: string;
  matchedAesthetics: string[];
  matchedCharacteristics: string[];
  priceTierSavingsLabel: string;
}

export interface ClothingAnalysisResult {
  recognized: boolean;
  rejectionReason: string;
  clothingType: string;
  silhouette?: string;
  mainColors: string[];
  material: string;
  details?: string[];
  fashionAesthetic: string;
  styleCharacteristics: string[];
  confidenceNote: string;
}

export type UserRole = 'user' | 'admin';

export interface UserSettingsDTO {
  id: number;
  uid: string;
  email: string;
  role: UserRole;
  defaultBudgetSlug: BudgetOptionSlug;
  maxPopularityScore: number;
}

export interface SearchResponseDTO {
  mode: 'brand' | 'photo' | 'manual';
  budgetApplied: string;
  maxPopularityApplied?: number;
  sourceBrand?: BrandSummaryDTO;
  analyzedCharacteristics?: ClothingAnalysisResult;
  matchedProducts?: ProductMatchDTO[];
  alternatives: AlternativeBrandMatchDTO[];
  message?: string;
  suggestedBrands?: Array<{ slug: string; name: string; primaryAesthetic: string }>;
}

export interface AdminOverviewDTO {
  totalBrands: number;
  totalProducts: number;
  verifiedImages: number;
  missingImages: number;
  totalUsers: number;
  activeUsers30d: number;
  inactiveUsers30d: number;
  totalSavedEntries: number;
}

export interface AdminRegularUserDTO {
  id: number;
  email: string;
  createdAt: string | null;
  lastActiveAt: string | null;
  savedCount: number;
}

export interface AdminBrandItemDTO {
  id: number;
  slug: string;
  name: string;
  originCountry: string;
  foundedYear: number;
  primaryAesthetic: string;
  priceSegmentId: number;
  priceSegmentName: string;
  popularityScore: number;
  productCount: number;
}

export interface AdminProductItemDTO {
  id: number;
  brandId: number;
  brandName: string;
  name: string;
  clothingType: string;
  material: string;
  priceUsd: number;
  imageUrl: string | null;
  silhouette: string;
}

export interface PaginatedResponseDTO<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateAdminBrandPayload {
  name: string;
  slug?: string;
  originCountry: string;
  foundedYear: number;
  description: string;
  primaryAesthetic: string;
  priceSegmentId: number;
  popularityScore: number;
  monogram?: string;
  imageUrl?: string;
  websiteUrl?: string;
  signatureMaterials?: string[];
  keyCharacteristics?: string[];
  aestheticIds?: number[];
  aestheticSlugs?: string[];
}
