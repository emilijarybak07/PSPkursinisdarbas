import { useState } from 'react';
import type { AestheticDTO, BrandSummaryDTO, PriceSegmentDTO } from '../types/fashion.ts';
import { BrandCard } from './BrandCard.tsx';

interface DirectorySectionProps {
  aesthetics: AestheticDTO[];
  brands: BrandSummaryDTO[];
  priceSegments: PriceSegmentDTO[];
  savedBrandIds: number[];
  savingId: number | null;
  onToggleSave: (brandId: number) => void;
  onFindSimilar: (brandName: string) => void;
  onExploreAesthetic: (aesthetic: AestheticDTO) => void;
  isAdmin?: boolean;
  onAdminUpdateBrand?: (
    brandId: number,
    updates: { popularityScore: number; priceSegmentId: number },
  ) => Promise<void>;
}

const CAPSULE_IMAGE = '/src/assets/images/aesthetic_streetwear_capsule_1797332787216.jpg';

export function DirectorySection({
  aesthetics,
  brands,
  priceSegments,
  savedBrandIds,
  savingId,
  onToggleSave,
  onFindSimilar,
  onExploreAesthetic,
  isAdmin = false,
  onAdminUpdateBrand,
}: DirectorySectionProps) {
  const [selectedAesthetic, setSelectedAesthetic] = useState<string>('all');
  const [selectedSegment, setSelectedSegment] = useState<string>('all');

  const filteredBrands = brands.filter((brand) => {
    const matchesAes =
      selectedAesthetic === 'all' ||
      brand.primaryAesthetic === selectedAesthetic ||
      brand.aesthetics.some((a) => a.name === selectedAesthetic);
    const matchesSeg =
      selectedSegment === 'all' || brand.priceSegment.slug === selectedSegment;
    return matchesAes && matchesSeg;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 py-12 sm:px-6">
      {/* Aesthetic Taxonomy Grid */}
      <section id="aesthetics-section">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-[#EAB308]">Style Taxonomy</p>
            <h2 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#F4F4F0] sm:text-4xl">
              Explore by Fashion Aesthetic
            </h2>
          </div>
          <p className="max-w-md text-sm text-zinc-400">
            Pick an aesthetic lane to surface lesser-known labels and underground ateliers sharing its DNA.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {aesthetics.map((aes, idx) => {
            const cardImage =
              idx === 0 && aes.slug === 'heritage-workwear'
                ? CAPSULE_IMAGE
                : aes.slug === 'technical-gorpcore'
                  ? CAPSULE_IMAGE
                  : aes.visualImage;
            return (
              <button
                key={aes.id}
                type="button"
                onClick={() => onExploreAesthetic(aes)}
                className="group cursor-pointer overflow-hidden rounded-sm border border-zinc-800 bg-[#15171C] text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-zinc-700"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-zinc-900">
                  <img
                    src={cardImage}
                    alt={aes.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 to-transparent" />
                  <span className="absolute bottom-3 left-3 text-xs font-semibold text-[#FACC15]">
                    Explore Matches
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="text-base font-bold text-[#F4F4F0]">{aes.name}</h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {aes.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Full Brand Directory */}
      <section id="directory-section">
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-semibold text-[#EAB308]">Brand Index</p>
            <h2 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#F4F4F0] sm:text-4xl">
              Indexed Fashion Labels ({filteredBrands.length})
            </h2>
          </div>

          <div className="grid w-full grid-cols-1 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3">
            <select
              aria-label="Filter directory by aesthetic"
              value={selectedAesthetic}
              onChange={(e) => setSelectedAesthetic(e.target.value)}
              className="min-h-[44px] w-full sm:w-auto rounded-sm border border-zinc-700 bg-[#15171C] px-3 py-2 text-xs font-medium text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
            >
              <option value="all">All Aesthetics</option>
              {aesthetics.map((a) => (
                <option key={a.id} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter directory by price segment"
              value={selectedSegment}
              onChange={(e) => setSelectedSegment(e.target.value)}
              className="min-h-[44px] w-full sm:w-auto rounded-sm border border-zinc-700 bg-[#15171C] px-3 py-2 text-xs font-medium text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
            >
              <option value="all">All Price Tiers</option>
              {priceSegments.map((s) => (
                <option key={s.id} value={s.slug}>
                  {s.name} (${s.minPriceUsd}–${s.maxPriceUsd})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBrands.map((brand) => (
            <BrandCard
              key={brand.id}
              brand={brand}
              isSaved={savedBrandIds.includes(brand.id)}
              savingId={savingId}
              onToggleSave={onToggleSave}
              onFindSimilar={onFindSimilar}
              isAdmin={isAdmin}
              priceSegments={priceSegments}
              onAdminUpdateBrand={onAdminUpdateBrand}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
