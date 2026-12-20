import { useEffect, useState } from 'react';
import type {
  ClothingAnalysisResult,
  PriceSegmentDTO,
  SearchResponseDTO,
} from '../types/fashion.ts';
import { BrandCard } from './BrandCard.tsx';
import { ProductMatchCard } from './ProductMatchCard.tsx';
import { StatusBanner, type BannerAction } from './StatusBanner.tsx';

export interface SearchErrorState {
  title: string;
  message: string;
  status?: number;
}

interface ResultsSectionProps {
  loading: boolean;
  error: SearchErrorState | null;
  unrecognizedPhoto: ClothingAnalysisResult | null;
  searchResult: SearchResponseDTO | null;
  savedBrandIds: number[];
  savingId: number | null;
  onToggleSave: (brandId: number) => void;
  onSelectBrandSuggestion: (brandName: string) => void;
  onSwitchToManual: () => void;
  onSwitchToPhoto?: () => void;
  onWidenBudget?: () => void;
  onSignIn?: () => void;
  onDismissError?: () => void;
  onDismissUnrecognizedPhoto?: () => void;
  isAdmin?: boolean;
  priceSegments?: PriceSegmentDTO[];
  onAdminUpdateBrand?: (
    brandId: number,
    updates: { popularityScore: number; priceSegmentId: number },
  ) => Promise<void>;
}

export function ResultsSection({
  loading,
  error,
  unrecognizedPhoto,
  searchResult,
  savedBrandIds,
  savingId,
  onToggleSave,
  onSelectBrandSuggestion,
  onSwitchToManual,
  onSwitchToPhoto,
  onWidenBudget,
  onSignIn,
  onDismissError,
  onDismissUnrecognizedPhoto,
  isAdmin = false,
  priceSegments = [],
  onAdminUpdateBrand,
}: ResultsSectionProps) {
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [dismissedEmptyProducts, setDismissedEmptyProducts] = useState(false);
  const [dismissedEmptyBrands, setDismissedEmptyBrands] = useState(false);

  useEffect(() => {
    setShowAllProducts(false);
    setDismissedEmptyProducts(false);
    setDismissedEmptyBrands(false);
  }, [searchResult]);

  if (loading) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6" aria-busy="true">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="h-7 w-52 sm:w-64 animate-pulse rounded-sm bg-zinc-800" />
          <div className="h-5 w-28 sm:w-40 animate-pulse rounded-sm bg-zinc-800" />
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-sm border border-zinc-800 bg-[#15171C]"
            >
              <div className="aspect-[4/3] animate-pulse bg-zinc-800" />
              <div className="space-y-3 p-5">
                <div className="h-4 w-24 animate-pulse rounded-sm bg-zinc-800" />
                <div className="h-6 w-40 animate-pulse rounded-sm bg-zinc-800" />
                <div className="h-14 w-full animate-pulse rounded-sm bg-zinc-900" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error) {
    const errorActions: BannerAction[] = [];
    if (error.status === 401 && onSignIn) {
      errorActions.push({ label: 'Sign In', onClick: onSignIn });
    }
    errorActions.push({
      label: 'Switch to Manual Style',
      variant: error.status === 401 ? 'secondary' : 'primary',
      onClick: onSwitchToManual,
    });
    if (onWidenBudget && error.status !== 401 && error.status !== 403) {
      errorActions.push({
        label: 'Widen Budget',
        variant: 'secondary',
        onClick: onWidenBudget,
      });
    }

    return (
      <section id="results-anchor" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <StatusBanner
          tone={error.status === 403 ? 'warning' : 'error'}
          title={error.title}
          message={error.message}
          actions={errorActions}
          onDismiss={onDismissError}
        />
      </section>
    );
  }

  if (unrecognizedPhoto) {
    const photoActions: BannerAction[] = [
      {
        label: 'Switch to Manual Style',
        onClick: onSwitchToManual,
      },
    ];
    if (onSwitchToPhoto) {
      photoActions.push({
        label: 'Try Another Photo',
        variant: 'secondary',
        onClick: onSwitchToPhoto,
      });
    }

    return (
      <section id="results-anchor" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <StatusBanner
          tone="warning"
          title="Could not recognize clothing in this photo"
          message={
            unrecognizedPhoto.rejectionReason ||
            'Please upload a clearer photo of a garment, jacket, knitwear, or trousers, or continue with manual style search.'
          }
          actions={photoActions}
          onDismiss={onDismissUnrecognizedPhoto}
        />
      </section>
    );
  }

  if (!searchResult) {
    return null;
  }

  const matchedProducts = searchResult.matchedProducts ?? [];
  const displayedProducts = showAllProducts ? matchedProducts : matchedProducts.slice(0, 6);

  return (
    <section id="results-anchor" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Reference Context Summary: Source Brand OR Gemini Photo Analysis */}
      {searchResult.sourceBrand && (
        <div className="mb-8 rounded-sm border border-zinc-800 bg-[#15171C] p-4 sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#EAB308]">Reference Brand Profile</p>
              <h2 className="font-display mt-1 text-2xl sm:text-4xl font-bold text-[#F4F4F0] break-words">
                Alternatives to {searchResult.sourceBrand.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                <span>{searchResult.sourceBrand.primaryAesthetic}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-zinc-300">
                  {searchResult.sourceBrand.priceSegment.name} ($
                  {searchResult.sourceBrand.priceSegment.minPriceUsd}–$
                  {searchResult.sourceBrand.priceSegment.maxPriceUsd})
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-zinc-300">
                  Popularity Index: {searchResult.sourceBrand.popularityScore} / 100
                </span>
              </div>
            </div>

            <div className="text-left md:text-right shrink-0">
              <span className="text-xs text-zinc-400">Active filter</span>
              <p className="text-sm font-semibold text-[#F4F4F0]">
                {searchResult.budgetApplied}
              </p>
            </div>
          </div>
        </div>
      )}

      {searchResult.analyzedCharacteristics && (
        <div className="mb-8 rounded-sm border border-zinc-800 bg-[#15171C] p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 max-w-2xl">
              <p className="text-xs font-semibold text-[#EAB308]">
                {searchResult.mode === 'photo'
                  ? 'Visual Garment Recognition'
                  : 'Selected Style Profile'}
              </p>
              <h2 className="font-display mt-1 text-2xl sm:text-4xl font-bold text-[#F4F4F0] break-words">
                {searchResult.analyzedCharacteristics.clothingType.trim()
                  ? `${searchResult.analyzedCharacteristics.fashionAesthetic} · ${searchResult.analyzedCharacteristics.clothingType}`
                  : searchResult.analyzedCharacteristics.fashionAesthetic}
              </h2>
              {searchResult.analyzedCharacteristics.confidenceNote && (
                <p className="mt-2 text-sm text-zinc-300">
                  {searchResult.analyzedCharacteristics.confidenceNote}
                </p>
              )}
            </div>

            {(searchResult.analyzedCharacteristics.mainColors.length > 0 ||
              searchResult.analyzedCharacteristics.material.trim().length > 0 ||
              Boolean(searchResult.analyzedCharacteristics.silhouette?.trim()) ||
              (searchResult.analyzedCharacteristics.details?.length ?? 0) > 0 ||
              searchResult.analyzedCharacteristics.styleCharacteristics.length > 0) && (
              <div className="grid grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-3 border-t border-zinc-800 pt-4 text-xs lg:border-t-0 lg:pt-0">
                {searchResult.analyzedCharacteristics.silhouette?.trim() && (
                  <div className="min-w-0">
                    <span className="text-zinc-400">Silhouette</span>
                    <p className="mt-0.5 font-semibold text-[#F4F4F0] break-words">
                      {searchResult.analyzedCharacteristics.silhouette}
                    </p>
                  </div>
                )}
                {searchResult.analyzedCharacteristics.mainColors.length > 0 && (
                  <div className="min-w-0">
                    <span className="text-zinc-400">Main Colors</span>
                    <p className="mt-0.5 font-semibold text-[#F4F4F0] break-words">
                      {searchResult.analyzedCharacteristics.mainColors.join(', ')}
                    </p>
                  </div>
                )}
                {searchResult.analyzedCharacteristics.material.trim().length > 0 && (
                  <div className="min-w-0">
                    <span className="text-zinc-400">Material</span>
                    <p className="mt-0.5 font-semibold text-[#F4F4F0] break-words">
                      {searchResult.analyzedCharacteristics.material}
                    </p>
                  </div>
                )}
                {searchResult.analyzedCharacteristics.details &&
                  searchResult.analyzedCharacteristics.details.length > 0 && (
                    <div className="col-span-2 min-w-0">
                      <span className="text-zinc-400">Construction Details</span>
                      <p className="mt-0.5 font-semibold text-[#F4F4F0] break-words">
                        {searchResult.analyzedCharacteristics.details.join(' · ')}
                      </p>
                    </div>
                  )}
                {searchResult.analyzedCharacteristics.styleCharacteristics.length > 0 && (
                  <div className="col-span-2 min-w-0">
                    <span className="text-zinc-400">Style Characteristics</span>
                    <p className="mt-0.5 font-semibold text-[#F4F4F0] break-words">
                      {searchResult.analyzedCharacteristics.styleCharacteristics.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Product-Level Visual Matching Results (Photo Mode) */}
      {searchResult.mode === 'photo' && (
        <div className="mb-12">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-bold text-[#F4F4F0]">
              <span className="font-mono-tabular text-[#FACC15]">
                {matchedProducts.length}
              </span>{' '}
              Visually Matched {matchedProducts.length === 1 ? 'Product' : 'Products'}
            </h3>
            <span className="text-xs text-zinc-400">
              Ranked by type, silhouette, color, material, details &amp; aesthetic
            </span>
          </div>

          {matchedProducts.length === 0 ? (
            !dismissedEmptyProducts && (
              <StatusBanner
                tone="warning"
                title="No matching individual products in this budget tier"
                message={`No catalog pieces closely matched those visual traits within ${searchResult.budgetApplied.toLowerCase()}. Widen your budget tier or refine characteristics manually.`}
                onDismiss={() => setDismissedEmptyProducts(true)}
                actions={[
                  ...(onWidenBudget
                    ? [{ label: 'Widen Budget', onClick: onWidenBudget }]
                    : []),
                  {
                    label: 'Switch to Manual Style',
                    variant: 'secondary',
                    onClick: onSwitchToManual,
                  },
                ]}
              />
            )
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {displayedProducts.map((product) => (
                  <ProductMatchCard
                    key={product.id}
                    product={product}
                    onSelectBrand={onSelectBrandSuggestion}
                  />
                ))}
              </div>
              {matchedProducts.length > 6 && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAllProducts((prev) => !prev)}
                    className="min-h-[44px] cursor-pointer rounded-sm border border-zinc-700 bg-[#15171C] px-5 py-2.5 text-xs font-semibold text-[#F4F4F0] hover:border-[#EAB308] hover:text-[#FACC15]"
                  >
                    {showAllProducts
                      ? 'Show Top 6 Products'
                      : `Show All ${matchedProducts.length} Matched Products`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Results Header */}
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold text-[#F4F4F0]">
          <span className="font-mono-tabular text-[#FACC15]">
            {searchResult.alternatives.length}
          </span>{' '}
          {searchResult.alternatives.length === 1 ? 'Alternative Brand' : 'Alternative Brands'} Ranked
          by Aesthetic Similarity
        </h3>
        <span className="text-xs text-zinc-400">
          Budget: {searchResult.budgetApplied}
          {searchResult.maxPopularityApplied !== undefined
            ? ` · Max Popularity: ${searchResult.maxPopularityApplied}/100`
            : ''}
        </span>
      </div>

      {/* Empty State / Brand Not Found Suggestions */}
      {searchResult.alternatives.length === 0 ? (
        <div className="space-y-4">
          {!dismissedEmptyBrands && (
            <StatusBanner
              tone="warning"
              title="No matching brands found for this filter"
              message={
                searchResult.message ||
                'No suitable alternatives matched those exact criteria in our database.'
              }
              onDismiss={() => setDismissedEmptyBrands(true)}
              actions={[
                ...(onWidenBudget && searchResult.sourceBrand
                  ? [{ label: 'Widen Budget', onClick: onWidenBudget }]
                  : onWidenBudget && searchResult.mode !== 'brand'
                    ? [{ label: 'Widen Budget', onClick: onWidenBudget }]
                    : []),
                {
                  label: 'Switch to Manual Style',
                  variant: 'secondary',
                  onClick: onSwitchToManual,
                },
              ]}
            />
          )}

          {searchResult.suggestedBrands && searchResult.suggestedBrands.length > 0 && (
            <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-5 text-center">
              <p className="text-xs text-zinc-400">Try searching one of these catalog brands:</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {searchResult.suggestedBrands.map((b) => (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => onSelectBrandSuggestion(b.name)}
                    className="min-h-[42px] cursor-pointer rounded-sm border border-zinc-700 bg-[#0D0E11] px-3.5 py-2 text-xs font-semibold text-[#F4F4F0] hover:border-[#EAB308] hover:text-[#FACC15] whitespace-nowrap"
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {searchResult.alternatives.map((brand) => (
            <BrandCard
              key={brand.id}
              brand={brand}
              isSaved={savedBrandIds.includes(brand.id)}
              savingId={savingId}
              onToggleSave={onToggleSave}
              onFindSimilar={onSelectBrandSuggestion}
              isAdmin={isAdmin}
              priceSegments={priceSegments}
              onAdminUpdateBrand={onAdminUpdateBrand}
            />
          ))}
        </div>
      )}
    </section>
  );
}
