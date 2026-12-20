import { useState } from 'react';
import { ArrowUpRight, ImageOff } from 'lucide-react';
import type { ProductMatchDTO } from '../types/fashion.ts';

interface ProductMatchCardProps {
  product: ProductMatchDTO;
  onSelectBrand?: (brandName: string) => void;
}

export function ProductMatchCard({ product, onSelectBrand }: ProductMatchCardProps) {
  const [imgError, setImgError] = useState(false);
  const hasImage = Boolean(product.imageUrl) && !imgError;

  return (
    <article className="flex flex-col overflow-hidden rounded-sm border border-zinc-800 bg-[#15171C] transition-transform duration-200 hover:-translate-y-0.5 hover:border-zinc-700">
      {/* Individual Product Image (or explicit pending state; never substitutes brand lookbook imagery) */}
      <div className="relative aspect-square w-full overflow-hidden bg-[#0D0E11]">
        {hasImage ? (
          <img
            src={product.imageUrl!}
            alt={`${product.name} by ${product.brandName}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#0D0E11] p-6 text-center">
            <ImageOff className="h-7 w-7 text-zinc-600" />
            <span className="font-mono-tabular mt-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Product image pending
            </span>
            <span className="mt-1 text-xs text-zinc-500">
              {product.clothingType} · {product.material}
            </span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />

        <div className="font-mono-tabular absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-sm border border-zinc-700 bg-[#0D0E11]/90 text-xs font-semibold tracking-wider text-[#F4F4F0]">
          {product.brandMonogram}
        </div>

        <div className="absolute inset-x-3.5 bottom-2.5 flex items-end justify-between gap-2 text-[#F4F4F0]">
          <span className="min-w-0 truncate text-xs font-medium text-zinc-300">
            {product.clothingType} · {product.priceSegment.name}
          </span>
          <span className="font-mono-tabular shrink-0 text-xs font-semibold text-[#FACC15]">
            {product.similarityScore}% Match
          </span>
        </div>
      </div>

      {/* Product Details */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#EAB308]">{product.brandName}</p>
            <h4 className="mt-0.5 text-base font-bold leading-snug tracking-tight text-[#F4F4F0]">
              {product.name}
            </h4>
          </div>
          <span className="font-mono-tabular text-base font-bold text-[#FACC15] whitespace-nowrap shrink-0">
            ${product.priceUsd}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span className="text-zinc-300">{product.material}</span>
          {product.silhouette && (
            <>
              <span aria-hidden="true">·</span>
              <span>{product.silhouette}</span>
            </>
          )}
          {product.mainColors.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{product.mainColors.join(', ')}</span>
            </>
          )}
        </div>

        {product.matchedAttributes.length > 0 && (
          <p className="mt-2.5 text-[11px] font-medium text-zinc-300">
            Matched cues:{' '}
            <span className="text-zinc-400">{product.matchedAttributes.join(' · ')}</span>
          </p>
        )}

        {/* Brand Popularity Score from Database */}
        <div className="mt-4 border-t border-zinc-800 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-400">Brand Popularity Index</span>
            <span className="font-mono-tabular font-semibold text-[#F4F4F0]">
              {product.brandPopularityScore} / 100
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-zinc-800">
            <div
              className="h-full bg-[#EAB308] transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, product.brandPopularityScore))}%`,
              }}
            />
          </div>
        </div>

        {/* Visual Matching Explanation */}
        <div className="mt-4 rounded-sm border border-zinc-800 bg-[#1B1E25] p-3.5">
          <p className="text-xs font-semibold text-[#F4F4F0]">Why this piece matches</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-300">{product.explanation}</p>
        </div>

        {/* Footer Actions */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
          <a
            href={product.brandWebsiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#F4F4F0] hover:text-[#FACC15] hover:underline whitespace-nowrap shrink-0"
          >
            Visit {product.brandName}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          {onSelectBrand && (
            <button
              type="button"
              onClick={() => onSelectBrand(product.brandName)}
              className="inline-flex min-h-[36px] cursor-pointer items-center text-xs font-semibold text-[#EAB308] hover:text-[#FACC15] hover:underline whitespace-nowrap shrink-0"
            >
              More from Label
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
