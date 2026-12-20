import { asc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aesthetics,
  brandAesthetics,
  brands,
  priceSegments,
  products,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import type {
  AestheticDTO,
  AlternativeBrandMatchDTO,
  BrandSummaryDTO,
  BudgetOptionSlug,
  ClothingAnalysisResult,
  PriceSegmentDTO,
  ProductDTO,
  ProductMatchDTO,
  SearchResponseDTO,
} from '../types/fashion.ts';

interface HydratedBrand extends BrandSummaryDTO {
  aestheticIds: Map<number, number>; // aestheticId -> affinityWeight
  aestheticSlugs: Map<string, number>;
}

async function loadCatalogFromDb(): Promise<{
  brandsList: HydratedBrand[];
  aestheticsList: AestheticDTO[];
  segmentsList: PriceSegmentDTO[];
  aesById: Map<number, AestheticDTO>;
}> {
  await ensureDatabaseSeeded();

  const [segRows, aesRows, brandRows, linkRows, prodRows] = await Promise.all([
    db.select().from(priceSegments).orderBy(asc(priceSegments.tierRank)),
    db.select().from(aesthetics).orderBy(asc(aesthetics.id)),
    db.select().from(brands).orderBy(asc(brands.name)),
    db.select().from(brandAesthetics),
    db.select().from(products).orderBy(asc(products.id)),
  ]);

  const segById = new Map<number, PriceSegmentDTO>(segRows.map((s) => [s.id, s]));
  const aesById = new Map<number, AestheticDTO>(aesRows.map((a) => [a.id, a]));

  const productsByBrand = new Map<number, typeof prodRows>();
  for (const p of prodRows) {
    const existing = productsByBrand.get(p.brandId) ?? [];
    existing.push(p);
    productsByBrand.set(p.brandId, existing);
  }

  const linksByBrand = new Map<number, typeof linkRows>();
  for (const l of linkRows) {
    const existing = linksByBrand.get(l.brandId) ?? [];
    existing.push(l);
    linksByBrand.set(l.brandId, existing);
  }

  const brandsList: HydratedBrand[] = brandRows
    .map((b) => {
      const seg = segById.get(b.priceSegmentId);
      if (!seg) return null;

      const links = linksByBrand.get(b.id) ?? [];
      const aestheticIds = new Map<number, number>();
      const aestheticSlugs = new Map<string, number>();
      const brandAesSummary: Array<{ slug: string; name: string; affinityWeight: number }> = [];

      for (const l of links) {
        aestheticIds.set(l.aestheticId, l.affinityWeight);
        const aes = aesById.get(l.aestheticId);
        if (aes) {
          aestheticSlugs.set(aes.slug, l.affinityWeight);
          brandAesSummary.push({
            slug: aes.slug,
            name: aes.name,
            affinityWeight: l.affinityWeight,
          });
        }
      }

      brandAesSummary.sort((a, z) => z.affinityWeight - a.affinityWeight);

      return {
        id: b.id,
        slug: b.slug,
        name: b.name,
        originCountry: b.originCountry,
        foundedYear: b.foundedYear,
        description: b.description,
        primaryAesthetic: b.primaryAesthetic,
        priceSegment: seg,
        popularityScore: b.popularityScore,
        monogram: b.monogram,
        imageUrl: b.imageUrl,
        websiteUrl: b.websiteUrl,
        signatureMaterials: b.signatureMaterials,
        keyCharacteristics: b.keyCharacteristics,
        aesthetics: brandAesSummary,
        products: productsByBrand.get(b.id) ?? [],
        aestheticIds,
        aestheticSlugs,
      };
    })
    .filter((item): item is HydratedBrand => item !== null);

  return {
    brandsList,
    aestheticsList: aesRows,
    segmentsList: segRows,
    aesById,
  };
}

function stripInternalFields(b: HydratedBrand): BrandSummaryDTO {
  const { aestheticIds: _a, aestheticSlugs: _s, ...dto } = b;
  return dto;
}

function resolveMaxTierRank(
  budgetSlug: BudgetOptionSlug,
  segmentsList: PriceSegmentDTO[],
  sourceBrand?: HydratedBrand,
): { maxTierRank: number; label: string } {
  if (budgetSlug === 'all') {
    return { maxTierRank: 5, label: 'All price tiers' };
  }
  if (budgetSlug === 'cheaper' && sourceBrand) {
    const cap = Math.max(1, sourceBrand.priceSegment.tierRank - 1);
    const seg = segmentsList.find((s) => s.tierRank === cap);
    return {
      maxTierRank: cap,
      label: seg
        ? `More affordable than ${sourceBrand.name} (up to $${seg.maxPriceUsd})`
        : `More affordable than ${sourceBrand.name}`,
    };
  }
  const selected = segmentsList.find((s) => s.slug === budgetSlug);
  if (selected) {
    return {
      maxTierRank: selected.tierRank,
      label: `${selected.name} (up to $${selected.maxPriceUsd})`,
    };
  }
  return { maxTierRank: 3, label: 'Mid-Range & below (up to $490)' };
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
}

export async function getCatalogData() {
  const { brandsList, aestheticsList, segmentsList } = await loadCatalogFromDb();
  return {
    brands: brandsList.map(stripInternalFields),
    aesthetics: aestheticsList,
    priceSegments: segmentsList,
  };
}

export async function searchAlternativesByBrand(
  brandQuery: string,
  budgetSlug: BudgetOptionSlug = 'cheaper',
  maxPopularityScore?: number,
): Promise<SearchResponseDTO> {
  const { brandsList, segmentsList, aesById } = await loadCatalogFromDb();
  const normalizedQuery = normalizeToken(brandQuery);

  if (!normalizedQuery) {
    return {
      mode: 'brand',
      budgetApplied: 'Please enter a brand name',
      alternatives: [],
      message: 'Enter a fashion brand name such as Acne Studios, The Row, Toteme, or Rick Owens.',
      suggestedBrands: brandsList
        .slice()
        .sort((a, b) => b.popularityScore - a.popularityScore)
        .slice(0, 6)
        .map((b) => ({
          slug: b.slug,
          name: b.name,
          primaryAesthetic: b.primaryAesthetic,
        })),
    };
  }

  const exactMatch = brandsList.find(
    (b) => normalizeToken(b.name) === normalizedQuery || b.slug === brandQuery.toLowerCase().trim(),
  );
  const partialMatch =
    exactMatch ??
    brandsList.find(
      (b) =>
        normalizeToken(b.name).includes(normalizedQuery) ||
        normalizedQuery.includes(normalizeToken(b.name)),
    );

  if (!partialMatch) {
    return {
      mode: 'brand',
      budgetApplied: budgetSlug,
      alternatives: [],
      message: `No brand matching "${brandQuery}" was found in our catalog. Select one of the benchmark labels below or try searching by garment photo.`,
      suggestedBrands: brandsList
        .slice()
        .sort((a, b) => b.popularityScore - a.popularityScore)
        .slice(0, 8)
        .map((b) => ({
          slug: b.slug,
          name: b.name,
          primaryAesthetic: b.primaryAesthetic,
        })),
    };
  }

  const sourceBrand = partialMatch;
  const { maxTierRank, label } = resolveMaxTierRank(budgetSlug, segmentsList, sourceBrand);

  const popularityCap =
    typeof maxPopularityScore === 'number' &&
    Number.isFinite(maxPopularityScore) &&
    maxPopularityScore >= 0 &&
    maxPopularityScore < 100
      ? Math.round(maxPopularityScore)
      : undefined;

  const candidates = brandsList.filter((candidate) => {
    // Rule: Never recommend the same brand as the original
    if (candidate.id === sourceBrand.id) return false;
    // Rule: Filter results by the selected budget
    if (candidate.priceSegment.tierRank > maxTierRank) return false;
    // Rule: Optional per-user popularity cap
    if (popularityCap !== undefined && candidate.popularityScore > popularityCap) return false;
    return true;
  });

  const scored: AlternativeBrandMatchDTO[] = candidates
    .map((candidate) => {
      // 1. Aesthetic similarity from Brand_Aesthetics affinity weights (max 65 pts)
      let weightedIntersection = 0;
      let sourceTotalWeight = 0;
      const matchedAestheticEntries: Array<{ name: string; overlapWeight: number; candWeight: number }> = [];

      for (const [aesId, sourceWeight] of sourceBrand.aestheticIds.entries()) {
        sourceTotalWeight += sourceWeight;
        const candWeight = candidate.aestheticIds.get(aesId) ?? 0;
        if (candWeight > 0) {
          const overlapWeight = Math.min(sourceWeight, candWeight);
          weightedIntersection += overlapWeight;
          const aes = aesById.get(aesId);
          if (aes) {
            matchedAestheticEntries.push({
              name: aes.name,
              overlapWeight,
              candWeight,
            });
          }
        }
      }

      matchedAestheticEntries.sort((a, b) => {
        if (b.overlapWeight !== a.overlapWeight) {
          return b.overlapWeight - a.overlapWeight;
        }
        return b.candWeight - a.candWeight;
      });
      const matchedAesthetics = matchedAestheticEntries.map((entry) => entry.name);

      const aestheticScore =
        sourceTotalWeight > 0 ? (weightedIntersection / sourceTotalWeight) * 65 : 0;

      // 2. Characteristic overlap (max 20 pts)
      const sourceChars = new Set(sourceBrand.keyCharacteristics.map(normalizeToken));
      const matchedCharacteristics = candidate.keyCharacteristics.filter((c) =>
        sourceChars.has(normalizeToken(c)),
      );
      const charScore =
        sourceChars.size > 0
          ? Math.min(20, (matchedCharacteristics.length / Math.min(4, sourceChars.size)) * 20)
          : 0;

      // 3. Material & product category overlap (max 15 pts)
      const sourceMaterials = new Set(sourceBrand.signatureMaterials.map(normalizeToken));
      const matchedMaterials = candidate.signatureMaterials.filter((m) =>
        Array.from(sourceMaterials).some(
          (sm) => sm.includes(normalizeToken(m)) || normalizeToken(m).includes(sm),
        ),
      );
      const materialScore = Math.min(15, matchedMaterials.length * 7.5);

      const similarityScore = Math.min(
        99,
        Math.round(aestheticScore + charScore + materialScore),
      );

      // Build factual explanation citing DB values
      const tierDelta = sourceBrand.priceSegment.tierRank - candidate.priceSegment.tierRank;
      const priceTierSavingsLabel =
        tierDelta > 0
          ? `${tierDelta} price ${tierDelta === 1 ? 'tier' : 'tiers'} lower (${candidate.priceSegment.name} · $${candidate.priceSegment.minPriceUsd}–$${candidate.priceSegment.maxPriceUsd})`
          : `${candidate.priceSegment.name} tier ($${candidate.priceSegment.minPriceUsd}–$${candidate.priceSegment.maxPriceUsd})`;

      const sharedAesText =
        matchedAesthetics.length > 0
          ? matchedAesthetics.slice(0, 2).join(' & ')
          : candidate.primaryAesthetic;

      const charText =
        matchedCharacteristics.length > 0
          ? ` sharing ${matchedCharacteristics.slice(0, 3).join(', ')} cues`
          : '';

      const popularityNote =
        candidate.popularityScore < sourceBrand.popularityScore
          ? `with a lower mainstream profile (${candidate.popularityScore}/100 vs. ${sourceBrand.popularityScore}/100)`
          : `with a ${candidate.popularityScore}/100 popularity index`;

      const explanation = `Aligned with ${sourceBrand.name}'s ${sharedAesText} aesthetic${charText}. Positioned in the ${candidate.priceSegment.name} segment ($${candidate.priceSegment.minPriceUsd}–$${candidate.priceSegment.maxPriceUsd}) ${popularityNote}.`;

      return {
        ...stripInternalFields(candidate),
        similarityScore,
        explanation,
        matchedAesthetics,
        matchedCharacteristics,
        priceTierSavingsLabel,
      };
    })
    // Filter out very weak unrelated matches (< 25% similarity)
    .filter((item) => item.similarityScore >= 25)
    // Rank primarily by aesthetic similarity, then prefer less mainstream (lower popularity)
    .sort((a, b) => {
      if (b.similarityScore !== a.similarityScore) {
        return b.similarityScore - a.similarityScore;
      }
      return a.popularityScore - b.popularityScore;
    });

  return {
    mode: 'brand',
    budgetApplied: label,
    ...(popularityCap !== undefined ? { maxPopularityApplied: popularityCap } : {}),
    sourceBrand: stripInternalFields(sourceBrand),
    alternatives: scored,
    message:
      scored.length === 0
        ? popularityCap !== undefined
          ? `No ${label.toLowerCase()} alternatives with popularity <= ${popularityCap}/100 matched ${sourceBrand.name}'s aesthetic. Try raising your popularity cap or widening your budget tier.`
          : `No ${label.toLowerCase()} alternatives matched ${sourceBrand.name}'s aesthetic in the database. Try widening your budget tier to discover more independent brands.`
        : undefined,
  };
}

const CLOTHING_TYPE_GROUPS: Record<string, string[]> = {
  coat: ['overcoat', 'trench coat', 'trench', 'coat', 'wrap coat', 'car coat', 'parka', 'mac', 'duster'],
  jacket: [
    'chore jacket',
    'chore coat',
    'shell jacket',
    'jacket',
    'blouson',
    'overshirt',
    'coverall',
    'work jacket',
    'liner jacket',
    'down jacket',
    'windbreaker',
    'anorak',
  ],
  blazer: ['blazer', 'suit jacket', 'sport coat', 'tailored jacket'],
  knitwear: ['knitwear', 'sweater', 'crewneck', 'cardigan', 'pullover', 'knit', 'jumper'],
  trousers: [
    'trousers',
    'trouser',
    'pants',
    'pant',
    'slacks',
    'chinos',
    'cargo',
    'carpenter pant',
    'fatigue pant',
  ],
  denim: ['jeans', 'denim', 'raw denim', 'jean'],
  shirt: ['shirt', 'poplin shirt', 'button down', 'button up', 'blouse', 'chambray', 'oxford'],
  top: ['top', 'tunic', 'tee', 't shirt', 't-shirt', 'jersey'],
  vest: ['vest', 'gilet', 'down vest'],
  bag: ['bag', 'crossbody bag', 'backpack', 'pack', 'tote', 'rucksack'],
};

const CLOSE_GARMENT_FAMILIES: Array<Set<string>> = [
  new Set(['coat', 'jacket', 'blazer']),
  new Set(['jacket', 'vest', 'shirt']),
  new Set(['trousers', 'denim']),
  new Set(['shirt', 'top', 'knitwear']),
];

const COLOR_FAMILIES: string[][] = [
  ['black', 'noir', 'faded black', 'onyx', 'obsidian', 'jet'],
  ['charcoal', 'grey', 'gray', 'slate', 'heather grey', 'ash', 'anthracite', 'graphite'],
  ['white', 'off white', 'cream', 'ivory', 'ecru', 'bone', 'chalk', 'natural'],
  ['camel', 'beige', 'tan', 'sand', 'khaki', 'oatmeal', 'stone', 'taupe', 'espresso', 'brown', 'chocolate', 'rust'],
  ['navy', 'indigo', 'dark blue', 'blue', 'cobalt', 'denim blue', 'slate blue'],
  ['olive', 'sage', 'forest', 'moss', 'army green', 'green', 'khaki green'],
];

const MATERIAL_FAMILIES: string[][] = [
  ['wool', 'merino', 'merino wool', 'boiled wool', 'wool flannel', 'italian wool', 'hopsack', 'mohair', 'alpaca'],
  ['cashmere', 'recycled cashmere'],
  ['cotton canvas', 'canvas', 'cotton twill', 'twill', 'moleskin', 'drill', 'cotton gabardine', 'gabardine', 'heavyweight cotton'],
  ['cotton poplin', 'poplin', 'chambray', 'organic cotton', 'cotton', 'jersey', 'heavy jersey'],
  ['denim', 'selvedge denim', 'raw denim', 'japanese denim'],
  ['ripstop nylon', 'ripstop', 'technical nylon', 'stretch nylon', 'gore tex', 'pertex', 'technical pu', 'waterproof nylon', 'nylon', 'polyester', 'shell'],
  ['leather', 'calfskin', 'suede'],
  ['linen', 'hemp'],
];

const SILHOUETTE_KEYWORDS = [
  'oversized',
  'boxy',
  'wide leg',
  'barrel',
  'draped',
  'fluid',
  'elongated',
  'longline',
  'tailored',
  'structured',
  'relaxed',
  'straight',
  'tapered',
  'articulated',
  'ergonomic',
  'cropped',
  'wrap',
  'double breasted',
  'single breasted',
  'crossbody',
  'crescent',
];

const DETAIL_SYNONYMS: Array<[string, string[]]> = [
  ['utility pockets', ['utility pockets', 'patch pockets', 'patch pocket', 'tool pocket', 'thigh pocket', 'chest zip', 'cargo pocket', 'pockets']],
  ['welt pockets', ['welt pockets', 'welt pocket', 'slash pockets']],
  ['belted waist', ['belted waist', 'belted', 'belt', 'tie waist']],
  ['front pleats', ['front pleats', 'pleated', 'pleat', '1 tuck', 'tuck']],
  ['double-breasted', ['double breasted', 'double-breasted']],
  ['single-breasted', ['single breasted', 'single-breasted']],
  ['storm flap', ['storm flap', 'storm placket', 'storm welt']],
  ['hooded', ['hooded', 'hood', 'storm hood']],
  ['taped seams', ['taped seams', 'welded seams', 'waterproof']],
  ['corduroy collar', ['corduroy collar', 'contrast collar']],
  ['integrated scarf collar', ['integrated scarf collar', 'scarf', 'fringed']],
  ['button closure', ['button closure', 'horn buttons', 'corozo', 'tortoiseshell buttons', 'snap front', 'snap']],
  ['concealed placket', ['concealed placket', 'hidden placket', 'minimalist closure']],
  ['asymmetric closure', ['asymmetric closure', 'asymmetric', 'waterfall', 'diagonal']],
  ['zippered hardware', ['zippered hardware', 'zipper', 'zip', 'two way zip']],
  ['raglan sleeves', ['raglan sleeves', 'raglan']],
  ['dropped shoulders', ['dropped shoulders', 'drop shoulder']],
  ['raw edges', ['raw edges', 'raw hem', 'raw finish']],
  ['ribbed trim', ['ribbed trim', 'ribbed collar', 'ribbed cuffs', 'rib']],
  ['triple-stitched seams', ['triple stitched seams', 'triple needle', 'contrast stitching']],
  ['reinforced workwear panels', ['reinforced workwear panels', 'double knee', 'hammer loop']],
  ['reflective stitching', ['reflective stitching', 'reflective']],
  ['carabiner clasp', ['carabiner clasp', 'carabiner']],
];

function resolveClothingGroup(rawType: string): string | null {
  const norm = normalizeToken(rawType);
  if (!norm) return null;
  for (const [group, terms] of Object.entries(CLOTHING_TYPE_GROUPS)) {
    if (terms.some((term) => norm === term || norm.includes(term) || term.includes(norm))) {
      return group;
    }
  }
  return null;
}

function findColorFamily(colorNorm: string): number {
  return COLOR_FAMILIES.findIndex((fam) =>
    fam.some((c) => colorNorm === c || colorNorm.includes(c) || c.includes(colorNorm)),
  );
}

function findMaterialFamily(matNorm: string): number {
  return MATERIAL_FAMILIES.findIndex((fam) =>
    fam.some((m) => matNorm === m || matNorm.includes(m) || m.includes(matNorm)),
  );
}

function scoreClothingType(
  targetType: string,
  product: ProductDTO,
): { score: number; compatible: boolean; label?: string } {
  const targetNorm = normalizeToken(targetType);
  if (!targetNorm || targetNorm === 'apparel') {
    return { score: 12, compatible: true };
  }

  const prodTypeNorm = normalizeToken(product.clothingType);
  const prodNameNorm = normalizeToken(product.name);

  if (
    prodTypeNorm === targetNorm ||
    prodTypeNorm.includes(targetNorm) ||
    targetNorm.includes(prodTypeNorm) ||
    prodNameNorm.includes(targetNorm)
  ) {
    return { score: 25, compatible: true, label: product.clothingType };
  }

  const targetGroup = resolveClothingGroup(targetType);
  const prodGroup = resolveClothingGroup(product.clothingType) ?? resolveClothingGroup(product.name);

  if (targetGroup && prodGroup) {
    if (targetGroup === prodGroup) {
      return { score: 21, compatible: true, label: product.clothingType };
    }
    const isClose = CLOSE_GARMENT_FAMILIES.some(
      (family) => family.has(targetGroup) && family.has(prodGroup),
    );
    if (isClose) {
      return { score: 12, compatible: true, label: product.clothingType };
    }
    return { score: 0, compatible: false };
  }

  return { score: 4, compatible: true };
}

function scoreSilhouette(
  targetSilhouette: string,
  targetCharacteristics: string[],
  product: ProductDTO,
): { score: number; matched: boolean } {
  const prodSilNorm = normalizeToken(product.silhouette);
  const prodCombined = normalizeToken(
    `${product.silhouette} ${product.styleNotes} ${product.name}`,
  );
  const queryCombined = normalizeToken(
    `${targetSilhouette} ${targetCharacteristics.join(' ')}`,
  );

  if (!queryCombined) return { score: 0, matched: false };

  if (
    targetSilhouette.trim() &&
    prodSilNorm &&
    (prodSilNorm === normalizeToken(targetSilhouette) ||
      prodSilNorm.includes(normalizeToken(targetSilhouette)) ||
      normalizeToken(targetSilhouette).includes(prodSilNorm))
  ) {
    return { score: 18, matched: true };
  }

  const hits = SILHOUETTE_KEYWORDS.filter(
    (kw) => queryCombined.includes(kw) && prodCombined.includes(kw),
  );
  if (hits.length >= 2) {
    return { score: 17, matched: true };
  }
  if (hits.length === 1) {
    return { score: 12, matched: true };
  }
  return { score: 0, matched: false };
}

function scoreColors(
  targetColors: string[],
  productColors: string[],
): { score: number; matchedLabels: string[] } {
  if (targetColors.length === 0 || productColors.length === 0) {
    return { score: 0, matchedLabels: [] };
  }

  const matchedLabels: string[] = [];
  let exactHits = 0;
  let familyHits = 0;

  for (const prodColor of productColors) {
    const pNorm = normalizeToken(prodColor);
    const pFam = findColorFamily(pNorm);
    let hitExact = false;
    let hitFamily = false;

    for (const targetColor of targetColors) {
      const tNorm = normalizeToken(targetColor);
      if (!tNorm) continue;
      if (pNorm === tNorm || pNorm.includes(tNorm) || tNorm.includes(pNorm)) {
        hitExact = true;
        break;
      }
      const tFam = findColorFamily(tNorm);
      if (pFam !== -1 && tFam === pFam) {
        hitFamily = true;
      }
    }

    if (hitExact) {
      exactHits += 1;
      matchedLabels.push(prodColor);
    } else if (hitFamily) {
      familyHits += 1;
      matchedLabels.push(prodColor);
    }
  }

  const score = Math.min(14, exactHits * 10 + familyHits * 6);
  return { score, matchedLabels };
}

function scoreMaterial(
  targetMaterial: string,
  product: ProductDTO,
  brandMaterials: string[],
): { score: number; matchedLabel?: string } {
  const targetNorm = normalizeToken(targetMaterial);
  if (!targetNorm || targetNorm === 'mixed unclear' || targetNorm === 'any material') {
    return { score: 0 };
  }

  const prodMatNorm = normalizeToken(product.material);
  if (
    prodMatNorm &&
    (prodMatNorm === targetNorm ||
      prodMatNorm.includes(targetNorm) ||
      targetNorm.includes(prodMatNorm))
  ) {
    return { score: 15, matchedLabel: product.material };
  }

  const targetFam = findMaterialFamily(targetNorm);
  const prodFam = findMaterialFamily(prodMatNorm);
  if (targetFam !== -1 && prodFam === targetFam) {
    return { score: 11, matchedLabel: product.material };
  }

  const brandOverlap = brandMaterials.find((bm) => {
    const bmNorm = normalizeToken(bm);
    return (
      bmNorm.includes(targetNorm) ||
      targetNorm.includes(bmNorm) ||
      (targetFam !== -1 && findMaterialFamily(bmNorm) === targetFam)
    );
  });
  if (brandOverlap) {
    return { score: 5 };
  }

  return { score: 0 };
}

function scoreDetails(
  targetDetails: string[],
  targetChars: string[],
  product: ProductDTO,
): { score: number; matchedDetails: string[] } {
  const queryCombined = normalizeToken(
    `${targetDetails.join(' ')} ${targetChars.join(' ')}`,
  );
  if (!queryCombined) return { score: 0, matchedDetails: [] };

  const prodCombined = normalizeToken(
    `${product.details.join(' ')} ${product.styleNotes} ${product.name}`,
  );

  const matchedDetails: string[] = [];
  for (const [label, synonyms] of DETAIL_SYNONYMS) {
    const inQuery = synonyms.some((syn) => queryCombined.includes(syn));
    const inProd = synonyms.some((syn) => prodCombined.includes(syn));
    if (inQuery && inProd && !matchedDetails.includes(label)) {
      matchedDetails.push(label);
    }
  }

  // Also check direct substring matches on raw product.details strings
  for (const rawDetail of product.details) {
    const dNorm = normalizeToken(rawDetail);
    if (!dNorm) continue;
    const directMatch =
      targetDetails.some(
        (td) => normalizeToken(td).includes(dNorm) || dNorm.includes(normalizeToken(td)),
      ) ||
      targetChars.some(
        (tc) => normalizeToken(tc).includes(dNorm) || dNorm.includes(normalizeToken(tc)),
      );
    if (directMatch && !matchedDetails.includes(rawDetail)) {
      matchedDetails.push(rawDetail);
    }
  }

  return {
    score: Math.min(13, matchedDetails.length * 4.5),
    matchedDetails: matchedDetails.slice(0, 4),
  };
}

function scoreProductAesthetic(
  targetAestheticNorm: string,
  targetAesIds: Set<number>,
  aestheticsList: AestheticDTO[],
  brand: HydratedBrand,
  product: ProductDTO,
): { score: number; matchedAesthetic?: string } {
  let score = 0;
  let matchedAesthetic: string | undefined;

  const prodTagsNorm = product.aestheticTags.map(normalizeToken);
  if (
    targetAestheticNorm &&
    (prodTagsNorm.some(
      (tag) => tag.includes(targetAestheticNorm) || targetAestheticNorm.includes(tag),
    ) ||
      normalizeToken(brand.primaryAesthetic).includes(targetAestheticNorm) ||
      targetAestheticNorm.includes(normalizeToken(brand.primaryAesthetic)))
  ) {
    score += 10;
    matchedAesthetic = product.aestheticTags[0] || brand.primaryAesthetic;
  }

  for (const aes of brand.aesthetics) {
    const dbAes = aestheticsList.find((a) => a.slug === aes.slug);
    if (dbAes && targetAesIds.has(dbAes.id)) {
      score += (aes.affinityWeight / 100) * 6;
      if (!matchedAesthetic) {
        matchedAesthetic = aes.name;
      }
    }
  }

  return { score: Math.min(15, score), matchedAesthetic };
}

export function matchProductsByVisualAnalysis(
  brandsList: HydratedBrand[],
  aestheticsList: AestheticDTO[],
  analysis: ClothingAnalysisResult,
  maxTierRank: number,
  excludedBrandId?: number,
  maxPopularityScore?: number,
): ProductMatchDTO[] {
  const targetAestheticNorm = normalizeToken(analysis.fashionAesthetic);
  const targetChars = analysis.styleCharacteristics.map(normalizeToken).filter(Boolean);
  const targetDetails = analysis.details ?? [];
  const targetSilhouette = analysis.silhouette ?? '';

  const matchedDbAesthetics = aestheticsList.filter((aes) => {
    const aesNameNorm = normalizeToken(aes.name);
    if (
      targetAestheticNorm &&
      (aesNameNorm.includes(targetAestheticNorm) || targetAestheticNorm.includes(aesNameNorm))
    ) {
      return true;
    }
    return aes.keywords.some((kw) => {
      const kwNorm = normalizeToken(kw);
      return (
        kwNorm.length > 0 &&
        (targetChars.some((tc) => tc.includes(kwNorm) || kwNorm.includes(tc)) ||
          targetDetails.some(
            (td) => normalizeToken(td).includes(kwNorm) || kwNorm.includes(normalizeToken(td)),
          ))
      );
    });
  });

  const targetAesIds = new Set(matchedDbAesthetics.map((a) => a.id));

  const eligibleBrands = brandsList.filter((brand) => {
    if (excludedBrandId !== undefined && brand.id === excludedBrandId) return false;
    if (brand.priceSegment.tierRank > maxTierRank) return false;
    if (maxPopularityScore !== undefined && brand.popularityScore > maxPopularityScore) return false;
    return true;
  });

  const results: ProductMatchDTO[] = [];

  for (const brand of eligibleBrands) {
    for (const product of brand.products) {
      const typeRes = scoreClothingType(analysis.clothingType, product);
      if (!typeRes.compatible) {
        continue;
      }

      const silRes = scoreSilhouette(targetSilhouette, analysis.styleCharacteristics, product);
      const colorRes = scoreColors(analysis.mainColors, product.mainColors);
      const matRes = scoreMaterial(analysis.material, product, brand.signatureMaterials);
      const detailRes = scoreDetails(targetDetails, analysis.styleCharacteristics, product);
      const aesRes = scoreProductAesthetic(
        targetAestheticNorm,
        targetAesIds,
        aestheticsList,
        brand,
        product,
      );

      const rawTotal =
        typeRes.score +
        silRes.score +
        colorRes.score +
        matRes.score +
        detailRes.score +
        aesRes.score;

      const similarityScore = Math.min(99, Math.round(rawTotal));
      if (similarityScore < 32) {
        continue;
      }

      const matchedAttributes: string[] = [];
      if (typeRes.label) matchedAttributes.push(typeRes.label);
      if (silRes.matched && product.silhouette) matchedAttributes.push(product.silhouette);
      if (matRes.matchedLabel) matchedAttributes.push(matRes.matchedLabel);
      for (const col of colorRes.matchedLabels.slice(0, 2)) {
        if (!matchedAttributes.includes(col)) matchedAttributes.push(col);
      }
      for (const det of detailRes.matchedDetails.slice(0, 2)) {
        if (!matchedAttributes.includes(det)) matchedAttributes.push(det);
      }

      const explanationParts: string[] = [];
      if (typeRes.label && silRes.matched && product.silhouette) {
        explanationParts.push(
          `Shares a ${product.silhouette} ${typeRes.label.toLowerCase()} cut`,
        );
      } else if (typeRes.label) {
        explanationParts.push(`Matches your ${typeRes.label.toLowerCase()} silhouette`);
      }

      if (matRes.matchedLabel && colorRes.matchedLabels.length > 0) {
        explanationParts.push(
          `in ${matRes.matchedLabel.toLowerCase()} (${colorRes.matchedLabels.join('/')})`,
        );
      } else if (matRes.matchedLabel) {
        explanationParts.push(`crafted in ${matRes.matchedLabel.toLowerCase()}`);
      } else if (colorRes.matchedLabels.length > 0) {
        explanationParts.push(`with ${colorRes.matchedLabels.join('/')} tones`);
      }

      if (detailRes.matchedDetails.length > 0) {
        explanationParts.push(`featuring ${detailRes.matchedDetails.slice(0, 2).join(' & ')}`);
      }

      const aestheticContext = aesRes.matchedAesthetic || brand.primaryAesthetic;
      const explanation = `${explanationParts.join(' ')} within ${brand.name}'s ${aestheticContext} catalog ($${product.priceUsd} · Popularity ${brand.popularityScore}/100).`;

      results.push({
        ...product,
        brandSlug: brand.slug,
        brandName: brand.name,
        brandMonogram: brand.monogram,
        brandOriginCountry: brand.originCountry,
        brandWebsiteUrl: brand.websiteUrl,
        brandPrimaryAesthetic: brand.primaryAesthetic,
        brandPopularityScore: brand.popularityScore,
        priceSegment: brand.priceSegment,
        similarityScore,
        explanation,
        matchedAttributes: matchedAttributes.slice(0, 5),
      });
    }
  }

  results.sort((a, b) => {
    if (b.similarityScore !== a.similarityScore) {
      return b.similarityScore - a.similarityScore;
    }
    if (a.brandPopularityScore !== b.brandPopularityScore) {
      return a.brandPopularityScore - b.brandPopularityScore;
    }
    return a.priceUsd - b.priceUsd;
  });

  return results.slice(0, 12);
}

export async function searchAlternativesByCharacteristics(
  analysis: ClothingAnalysisResult,
  budgetSlug: BudgetOptionSlug = 'mid-range',
  mode: 'photo' | 'manual' = 'photo',
  excludedBrandQuery?: string,
  maxPopularityScore?: number,
): Promise<SearchResponseDTO> {
  const { brandsList, aestheticsList, segmentsList } = await loadCatalogFromDb();

  // For photo/manual search, 'cheaper' defaults to Mid-Range & below (tier 3)
  const effectiveSlug: BudgetOptionSlug = budgetSlug === 'cheaper' ? 'mid-range' : budgetSlug;
  const { maxTierRank, label } = resolveMaxTierRank(effectiveSlug, segmentsList);

  let excludedBrandId: number | undefined;
  if (excludedBrandQuery && normalizeToken(excludedBrandQuery)) {
    const normEx = normalizeToken(excludedBrandQuery);
    const matchedEx = brandsList.find(
      (b) =>
        normalizeToken(b.name) === normEx ||
        b.slug === excludedBrandQuery.toLowerCase().trim() ||
        normalizeToken(b.name).includes(normEx),
    );
    excludedBrandId = matchedEx?.id;
  }

  const targetAestheticNorm = normalizeToken(analysis.fashionAesthetic);
  const targetChars = analysis.styleCharacteristics.map(normalizeToken).filter(Boolean);
  const targetMaterialNorm = normalizeToken(analysis.material);
  const targetTypeNorm = normalizeToken(analysis.clothingType);

  // Find matching aesthetics in DB taxonomy
  const matchedDbAesthetics = aestheticsList.filter((aes) => {
    const aesNameNorm = normalizeToken(aes.name);
    if (
      targetAestheticNorm &&
      (aesNameNorm.includes(targetAestheticNorm) || targetAestheticNorm.includes(aesNameNorm))
    ) {
      return true;
    }
    const keywordOverlap = aes.keywords.some((kw) => {
      const kwNorm = normalizeToken(kw);
      return (
        kwNorm.length > 0 &&
        targetChars.some((tc) => tc.includes(kwNorm) || kwNorm.includes(tc))
      );
    });
    return keywordOverlap;
  });

  const targetAesIds = new Set(matchedDbAesthetics.map((a) => a.id));

  const popularityCap =
    typeof maxPopularityScore === 'number' &&
    Number.isFinite(maxPopularityScore) &&
    maxPopularityScore >= 0 &&
    maxPopularityScore < 100
      ? Math.round(maxPopularityScore)
      : undefined;

  const candidates = brandsList.filter((b) => {
    if (excludedBrandId !== undefined && b.id === excludedBrandId) return false;
    if (b.priceSegment.tierRank > maxTierRank) return false;
    if (popularityCap !== undefined && b.popularityScore > popularityCap) return false;
    return true;
  });

  const scored: AlternativeBrandMatchDTO[] = candidates
    .map((candidate) => {
      // 1. Aesthetic match (max 55 pts)
      let aesScore = 0;
      const matchedAesthetics: string[] = [];
      const primaryAesNorm = normalizeToken(candidate.primaryAesthetic);

      if (
        targetAestheticNorm &&
        (primaryAesNorm.includes(targetAestheticNorm) ||
          targetAestheticNorm.includes(primaryAesNorm))
      ) {
        aesScore += 32;
      }

      for (const aes of candidate.aesthetics) {
        const dbAes = aestheticsList.find((a) => a.slug === aes.slug);
        if (dbAes && targetAesIds.has(dbAes.id)) {
          aesScore += (aes.affinityWeight / 100) * 28;
          if (!matchedAesthetics.includes(aes.name)) {
            matchedAesthetics.push(aes.name);
          }
        }
      }
      aesScore = Math.min(55, aesScore);

      // 2. Style characteristics overlap (max 25 pts)
      const matchedCharacteristics = candidate.keyCharacteristics.filter((kc) =>
        targetChars.some(
          (tc) => tc.includes(normalizeToken(kc)) || normalizeToken(kc).includes(tc),
        ),
      );
      const charScore = Math.min(25, matchedCharacteristics.length * 8.5);

      // 3. Clothing type & material match across DB products + signatureMaterials (max 20 pts)
      let productScore = 0;
      const matchingProducts = candidate.products.filter((p) => {
        const typeRes = scoreClothingType(analysis.clothingType, p);
        const typeMatch = targetTypeNorm ? typeRes.compatible && typeRes.score >= 21 : false;
        const matMatch =
          targetMaterialNorm &&
          targetMaterialNorm !== 'mixed unclear' &&
          normalizeToken(p.material).includes(targetMaterialNorm);
        return typeMatch || matMatch;
      });
      if (matchingProducts.length > 0) {
        productScore += 12;
      }
      const matOverlap = candidate.signatureMaterials.some(
        (m) =>
          targetMaterialNorm &&
          targetMaterialNorm !== 'mixed unclear' &&
          (normalizeToken(m).includes(targetMaterialNorm) ||
            targetMaterialNorm.includes(normalizeToken(m))),
      );
      if (matOverlap) {
        productScore += 8;
      }

      const similarityScore = Math.min(
        98,
        Math.round(aesScore + charScore + productScore),
      );

      const priceTierSavingsLabel = `${candidate.priceSegment.name} tier ($${candidate.priceSegment.minPriceUsd}–$${candidate.priceSegment.maxPriceUsd})`;

      const aestheticLead =
        matchedAesthetics.length > 0
          ? matchedAesthetics.slice(0, 2).join(' & ')
          : candidate.primaryAesthetic;

      const productMention =
        matchingProducts.length > 0
          ? ` Offers comparable ${matchingProducts[0].clothingType.toLowerCase()} pieces in ${matchingProducts[0].material.toLowerCase()}.`
          : '';

      const garmentPhrase = analysis.clothingType.trim()
        ? ` for your ${analysis.clothingType.trim().toLowerCase()}`
        : '';
      const leadAction =
        mode === 'photo'
          ? `Matches the ${aestheticLead} direction detected${garmentPhrase}`
          : `Aligned with the ${aestheticLead} aesthetic${garmentPhrase}`;
      const traitsSuffix =
        matchedCharacteristics.length > 0
          ? ` (${matchedCharacteristics.slice(0, 2).join(', ')})`
          : '';

      const explanation = `${leadAction}${traitsSuffix}.${productMention} Predefined popularity index: ${candidate.popularityScore}/100.`;

      return {
        ...stripInternalFields(candidate),
        similarityScore,
        explanation,
        matchedAesthetics,
        matchedCharacteristics,
        priceTierSavingsLabel,
      };
    })
    .filter((item) => item.similarityScore >= 25)
    .sort((a, b) => {
      if (b.similarityScore !== a.similarityScore) {
        return b.similarityScore - a.similarityScore;
      }
      return a.popularityScore - b.popularityScore;
    });

  const matchedProducts =
    mode === 'photo'
      ? matchProductsByVisualAnalysis(
          brandsList,
          aestheticsList,
          analysis,
          maxTierRank,
          excludedBrandId,
          popularityCap,
        )
      : undefined;

  return {
    mode,
    budgetApplied: label,
    ...(popularityCap !== undefined ? { maxPopularityApplied: popularityCap } : {}),
    analyzedCharacteristics: analysis,
    matchedProducts,
    alternatives: scored,
    message:
      scored.length === 0
        ? popularityCap !== undefined
          ? `No brands within ${label.toLowerCase()} and popularity <= ${popularityCap}/100 matched those characteristics. Try adjusting your popularity cap or budget tier.`
          : `No brands within ${label.toLowerCase()} closely matched those characteristics. Try expanding the budget selector to Contemporary or All Tiers.`
        : undefined,
  };
}
