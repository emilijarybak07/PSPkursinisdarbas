import { useState } from 'react';
import { ArrowUpRight, Bookmark, ChevronDown, ChevronUp, ImageOff, Pencil } from 'lucide-react';
import type {
  AlternativeBrandMatchDTO,
  BrandSummaryDTO,
  PriceSegmentDTO,
} from '../types/fashion.ts';

interface BrandCardProps {
  brand: AlternativeBrandMatchDTO | BrandSummaryDTO;
  isSaved: boolean;
  onToggleSave: (brandId: number) => void;
  onFindSimilar?: (brandName: string) => void;
  savingId: number | null;
  isAdmin?: boolean;
  priceSegments?: PriceSegmentDTO[];
  onAdminUpdateBrand?: (
    brandId: number,
    updates: { popularityScore: number; priceSegmentId: number },
  ) => Promise<void>;
}

function isAlternativeMatch(
  brand: AlternativeBrandMatchDTO | BrandSummaryDTO,
): brand is AlternativeBrandMatchDTO {
  return 'similarityScore' in brand;
}

export function BrandCard({
  brand,
  isSaved,
  onToggleSave,
  onFindSimilar,
  savingId,
  isAdmin = false,
  priceSegments = [],
  onAdminUpdateBrand,
}: BrandCardProps) {
  const [imgError, setImgError] = useState(false);
  const [showPieces, setShowPieces] = useState(false);
  const [failedProductIds, setFailedProductIds] = useState<Record<number, boolean>>({});
  const [editingAdmin, setEditingAdmin] = useState(false);
  const [draftPopularity, setDraftPopularity] = useState(brand.popularityScore);
  const [draftSegmentId, setDraftSegmentId] = useState(brand.priceSegment.id);
  const [adminSaving, setAdminSaving] = useState(false);

  const isAlt = isAlternativeMatch(brand);
  const isSaving = savingId === brand.id;

  async function handleAdminSave(e: React.FormEvent) {
    e.preventDefault();
    if (!onAdminUpdateBrand) return;
    setAdminSaving(true);
    try {
      await onAdminUpdateBrand(brand.id, {
        popularityScore: Math.max(0, Math.min(100, Math.round(draftPopularity))),
        priceSegmentId: draftSegmentId,
      });
      setEditingAdmin(false);
    } finally {
      setAdminSaving(false);
    }
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-sm border border-zinc-800 bg-[#15171C] transition-transform duration-200 hover:-translate-y-0.5 hover:border-zinc-700">
      {/* Brand Imagery + Monogram Stamp */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1B1E25]">
        {!imgError ? (
          <img
            src={brand.imageUrl}
            alt={`${brand.name} — ${brand.primaryAesthetic} lookbook`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1B1E25] to-[#0D0E11] p-6 text-center">
            <span className="font-display text-5xl font-bold tracking-wider text-[#F4F4F0]">
              {brand.monogram}
            </span>
            <span className="mt-2 text-xs text-zinc-400">{brand.primaryAesthetic}</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />

        {/* Architectural Monogram Stamp */}
        <div className="font-mono-tabular absolute top-3 left-3 flex h-10 w-10 items-center justify-center rounded-sm border border-zinc-700 bg-[#0D0E11]/90 text-xs font-semibold tracking-wider text-[#F4F4F0]">
          {brand.monogram}
        </div>

        {/* Save Action */}
        <button
          type="button"
          onClick={() => onToggleSave(brand.id)}
          disabled={isSaving}
          aria-label={isSaved ? `Remove ${brand.name} from saved brands` : `Save ${brand.name}`}
          className={`absolute top-3 right-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm border transition-colors ${
            isSaved
              ? 'border-[#EAB308] bg-[#EAB308] text-[#0D0E11]'
              : 'border-zinc-700 bg-[#0D0E11]/85 text-[#F4F4F0] hover:border-zinc-500 hover:bg-[#1B1E25]'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
        </button>

        {/* Bottom Scrim Metadata */}
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between text-[#F4F4F0]">
          <span className="text-xs font-medium text-zinc-300">
            {brand.originCountry} · Est. {brand.foundedYear}
          </span>
          {isAlt && (
            <span className="font-mono-tabular text-xs font-semibold text-[#FACC15]">
              {brand.similarityScore}% Match
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#EAB308]">{brand.primaryAesthetic}</p>
            <h3 className="mt-0.5 text-lg font-bold tracking-tight text-[#F4F4F0] break-words">
              {brand.name}
            </h3>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0">
            {brand.priceSegment.name}
          </span>
        </div>

        {/* Unboxed Metadata Line */}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span className="font-mono-tabular text-zinc-300">
            ${brand.priceSegment.minPriceUsd}–${brand.priceSegment.maxPriceUsd}
          </span>
          <span aria-hidden="true">·</span>
          <span>{brand.signatureMaterials.slice(0, 2).join(', ')}</span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-300">{brand.description}</p>

        {/* Popularity Score (0-100) from Database */}
        <div className="mt-4 border-t border-zinc-800 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-400">Popularity Index</span>
            <span className="font-mono-tabular font-semibold text-[#F4F4F0]">
              {brand.popularityScore} / 100
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-zinc-800">
            <div
              className="h-full bg-[#EAB308] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, brand.popularityScore))}%` }}
            />
          </div>
        </div>

        {/* Admin-Only Inline Catalog Editor */}
        {isAdmin && editingAdmin && (
          <form
            onSubmit={handleAdminSave}
            className="mt-4 space-y-3 rounded-sm border border-[#EAB308]/50 bg-[#0D0E11] p-3.5 text-xs"
          >
            <p className="font-semibold text-[#FACC15]">Admin Catalog Edit</p>
            <div>
              <label
                htmlFor={`admin-pop-${brand.id}`}
                className="block text-zinc-400"
              >
                Popularity Score (0–100)
              </label>
              <input
                id={`admin-pop-${brand.id}`}
                type="number"
                min={0}
                max={100}
                value={draftPopularity}
                onChange={(e) => setDraftPopularity(Number(e.target.value))}
                className="font-mono-tabular mt-1 w-full rounded-sm border border-zinc-700 bg-[#15171C] px-2.5 py-1.5 text-xs text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
              />
            </div>

            {priceSegments.length > 0 && (
              <div>
                <label
                  htmlFor={`admin-seg-${brand.id}`}
                  className="block text-zinc-400"
                >
                  Price Segment
                </label>
                <select
                  id={`admin-seg-${brand.id}`}
                  value={draftSegmentId}
                  onChange={(e) => setDraftSegmentId(Number(e.target.value))}
                  className="mt-1 w-full rounded-sm border border-zinc-700 bg-[#15171C] px-2.5 py-1.5 text-xs text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                >
                  {priceSegments.map((seg) => (
                    <option key={seg.id} value={seg.id}>
                      {seg.name} (${seg.minPriceUsd}–${seg.maxPriceUsd})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDraftPopularity(brand.popularityScore);
                  setDraftSegmentId(brand.priceSegment.id);
                  setEditingAdmin(false);
                }}
                className="min-h-[38px] cursor-pointer rounded-sm border border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adminSaving}
                className="min-h-[38px] cursor-pointer rounded-sm bg-[#EAB308] px-3 py-1 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] disabled:opacity-50"
              >
                {adminSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {/* Why it is a suitable alternative */}
        {isAlt && (
          <div className="mt-4 rounded-sm border border-zinc-800 bg-[#1B1E25] p-3.5">
            <p className="text-xs font-semibold text-[#F4F4F0]">Why it fits</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">{brand.explanation}</p>
          </div>
        )}

        {/* Signature Pieces Toggle */}
        {brand.products.length > 0 && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowPieces((prev) => !prev)}
              className="flex min-h-[40px] w-full cursor-pointer items-center justify-between border-t border-zinc-800 pt-3 text-xs font-medium text-zinc-300 hover:text-[#F4F4F0]"
            >
              <span>Key Pieces ({brand.products.length})</span>
              {showPieces ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {showPieces && (
              <ul className="mt-2.5 space-y-2.5 border-t border-zinc-800/80 pt-2.5">
                {brand.products.map((product) => {
                  const hasProdImage =
                    Boolean(product.imageUrl) && !failedProductIds[product.id];
                  return (
                    <li
                      key={product.id}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {hasProdImage ? (
                          <img
                            src={product.imageUrl!}
                            alt={`${product.name} by ${brand.name}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedProductIds((prev) => ({ ...prev, [product.id]: true }))
                            }
                            className="h-11 w-11 rounded-sm border border-zinc-700 bg-[#0D0E11] object-cover object-top shrink-0"
                          />
                        ) : (
                          <div
                            title="Product image pending"
                            className="flex h-11 w-11 items-center justify-center rounded-sm border border-zinc-800 bg-[#0D0E11] text-zinc-600 shrink-0"
                          >
                            <ImageOff className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#F4F4F0]">{product.name}</p>
                          <p className="truncate text-zinc-400">
                            {product.clothingType} · {product.material}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular font-semibold text-[#FACC15] whitespace-nowrap shrink-0">
                        ${product.priceUsd}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
          <a
            href={brand.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#F4F4F0] hover:text-[#FACC15] hover:underline whitespace-nowrap shrink-0"
          >
            Visit Brand
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <div className="flex items-center gap-3">
            {isAdmin && onAdminUpdateBrand && (
              <button
                type="button"
                onClick={() => {
                  setDraftPopularity(brand.popularityScore);
                  setDraftSegmentId(brand.priceSegment.id);
                  setEditingAdmin((prev) => !prev);
                }}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 text-xs font-semibold text-zinc-400 hover:text-[#FACC15] whitespace-nowrap shrink-0"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
            )}

            {onFindSimilar && (
              <button
                type="button"
                onClick={() => onFindSimilar(brand.name)}
                className="inline-flex min-h-[36px] cursor-pointer items-center text-xs font-semibold text-[#EAB308] hover:text-[#FACC15] hover:underline whitespace-nowrap shrink-0"
              >
                Find Alternatives
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
