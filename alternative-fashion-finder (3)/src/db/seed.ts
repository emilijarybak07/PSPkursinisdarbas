import { and, count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aesthetics,
  brandAesthetics,
  brands,
  priceSegments,
  products,
} from './schema.ts';

const IMG_SCANDI = '/src/assets/images/aesthetic_scandi_minimal_1797326536054.jpg';
const IMG_QUIET_LUXURY = '/src/assets/images/aesthetic_quiet_luxury_1797326533675.jpg';
const IMG_AVANT_GARDE = '/src/assets/images/aesthetic_avant_garde_1797326536686.jpg';
const IMG_WORKWEAR = '/src/assets/images/aesthetic_workwear_1797326537260.jpg';
const IMG_TECHWEAR = '/src/assets/images/aesthetic_techwear_1797326537495.jpg';
const IMG_ATELIER = '/src/assets/images/hero_fashion_atelier_1797326533102.jpg';

const SEED_PRICE_SEGMENTS = [
  {
    slug: 'budget',
    name: 'Budget',
    tierRank: 1,
    minPriceUsd: 35,
    maxPriceUsd: 130,
    description: 'Accessible everyday essentials and heritage utility staples under $130.',
  },
  {
    slug: 'accessible',
    name: 'Accessible',
    tierRank: 2,
    minPriceUsd: 110,
    maxPriceUsd: 275,
    description: 'Independent labels and direct-to-consumer ateliers from $110 to $275.',
  },
  {
    slug: 'mid-range',
    name: 'Mid-Range',
    tierRank: 3,
    minPriceUsd: 240,
    maxPriceUsd: 490,
    description: 'Craft-driven contemporary tailoring and studio knitwear from $240 to $490.',
  },
  {
    slug: 'contemporary',
    name: 'Contemporary',
    tierRank: 4,
    minPriceUsd: 460,
    maxPriceUsd: 950,
    description: 'Established designer diffusion and directional studio collections ($460–$950).',
  },
  {
    slug: 'luxury',
    name: 'Luxury',
    tierRank: 5,
    minPriceUsd: 920,
    maxPriceUsd: 3600,
    description: 'Runway houses, flagship ateliers, and archival luxury labels above $920.',
  },
];

const SEED_AESTHETICS = [
  {
    slug: 'scandinavian-minimalism',
    name: 'Scandinavian Minimalism',
    description:
      'Clean architectural proportions, muted tonal palettes, boxy wool outerwear, and effortless Nordic tailoring.',
    visualImage: IMG_SCANDI,
    keywords: [
      'oversized',
      'minimalist',
      'clean lines',
      'nordic',
      'relaxed tailoring',
      'wool coat',
      'neutral palette',
      'boxy silhouette',
      'trench',
      'pleated trousers',
    ],
  },
  {
    slug: 'quiet-luxury',
    name: 'Quiet Luxury',
    description:
      'Unbranded sophistication anchored in tactile cashmere, silk, fine leather, and impeccably balanced restraint.',
    visualImage: IMG_QUIET_LUXURY,
    keywords: [
      'cashmere',
      'monochrome',
      'unbranded',
      'elevated basics',
      'refined',
      'tailored',
      'suede',
      'oatmeal',
      'soft knitwear',
      'minimalist leather',
    ],
  },
  {
    slug: 'dark-avant-garde',
    name: 'Dark Avant-Garde',
    description:
      'Sculptural asymmetry, elongated drapery, raw monochrome textures, and architectural monochrome silhouettes.',
    visualImage: IMG_AVANT_GARDE,
    keywords: [
      'asymmetric',
      'draped',
      'monochrome',
      'black',
      'architectural',
      'elongated',
      'distressed',
      'layered',
      'raw hem',
      'avant-garde',
    ],
  },
  {
    slug: 'heritage-workwear',
    name: 'Heritage Workwear',
    description:
      'Utilitarian chore coats, heavyweight cotton canvas, selvedge denim, and durable utilitarian pocket construction.',
    visualImage: IMG_WORKWEAR,
    keywords: [
      'chore jacket',
      'canvas',
      'denim',
      'workwear',
      'utility pockets',
      'moleskin',
      'indigo',
      'carpenter',
      'heavyweight cotton',
      'rugged',
    ],
  },
  {
    slug: 'technical-gorpcore',
    name: 'Technical Gorpcore',
    description:
      'Weatherproof ripstop shells, articulated utility trousers, taped seams, and functional alpine ergonomics.',
    visualImage: IMG_TECHWEAR,
    keywords: [
      'ripstop',
      'waterproof',
      'shell jacket',
      'technical',
      'cargo',
      'nylon',
      'gorpcore',
      'articulated',
      'utility',
      'matte finish',
    ],
  },
  {
    slug: 'parisian-effortless',
    name: 'Parisian Effortless',
    description:
      'Understated Left Bank tailoring, crisp shirting, relaxed blazers, and subtle vintage warmth.',
    visualImage: IMG_ATELIER,
    keywords: [
      'blazer',
      'poplin shirt',
      'parisian',
      'trench coat',
      'straight denim',
      'knit cardigan',
      'classic',
      'tailored',
      'relaxed elegance',
    ],
  },
  {
    slug: 'japanese-americana',
    name: 'Japanese Americana',
    description:
      'Obsessive fabric milling, vintage shuttle-loom denim, washed olive fatigues, and boxy loopwheel jerseys.',
    visualImage: IMG_WORKWEAR,
    keywords: [
      'selvedge',
      'fatigue',
      'chambray',
      'oxford shirt',
      'olive',
      'loopwheel',
      'americana',
      'twill',
      'vintage wash',
    ],
  },
  {
    slug: 'architectural-tailoring',
    name: 'Architectural Tailoring',
    description:
      'Sharp shoulder lines, structured wide-leg trousers, crisp suiting wool, and sculptural minimalism.',
    visualImage: IMG_SCANDI,
    keywords: [
      'structured',
      'wide-leg',
      'suiting',
      'double-breasted',
      'sharp lapels',
      'pleated',
      'wool gabardine',
      'minimalist tailoring',
    ],
  },
];

interface SeedBrand {
  slug: string;
  name: string;
  originCountry: string;
  foundedYear: number;
  description: string;
  primaryAesthetic: string;
  priceSegmentSlug: string;
  popularityScore: number;
  monogram: string;
  imageUrl: string;
  websiteUrl: string;
  signatureMaterials: string[];
  keyCharacteristics: string[];
  aesthetics: Array<{ slug: string; weight: number }>;
  products: Array<{
    name: string;
    clothingType: string;
    material: string;
    mainColors: string[];
    priceUsd: number;
    styleNotes: string;
  }>;
}

const SEED_BRANDS: SeedBrand[] = [
  // Luxury & High-Popularity Benchmarks
  {
    slug: 'the-row',
    name: 'The Row',
    originCountry: 'United States',
    foundedYear: 2006,
    description:
      'Benchmark American luxury house celebrated for whisper-quiet tailoring, sumptuous cashmere, and effortless sculptural proportion.',
    primaryAesthetic: 'Quiet Luxury',
    priceSegmentSlug: 'luxury',
    popularityScore: 94,
    monogram: 'TR',
    imageUrl: IMG_QUIET_LUXURY,
    websiteUrl: 'https://www.therow.com',
    signatureMaterials: ['Double-Faced Cashmere', 'Virgin Wool', 'Supple Calfskin'],
    keyCharacteristics: ['unbranded', 'relaxed tailoring', 'monochrome', 'fluid drape', 'elevated basics'],
    aesthetics: [
      { slug: 'quiet-luxury', weight: 98 },
      { slug: 'architectural-tailoring', weight: 88 },
      { slug: 'scandinavian-minimalism', weight: 74 },
    ],
    products: [
      {
        name: 'Margaux Belted Cashmere Coat',
        clothingType: 'Overcoat',
        material: 'Cashmere',
        mainColors: ['Oatmeal', 'Espresso'],
        priceUsd: 3450,
        styleNotes: 'Unlined double-faced cashmere with softly dropped shoulders.',
      },
      {
        name: 'Igor Pleated Wool Trousers',
        clothingType: 'Trousers',
        material: 'Virgin Wool',
        mainColors: ['Charcoal', 'Black'],
        priceUsd: 1390,
        styleNotes: 'Deep front pleats and full-length wide leg.',
      },
    ],
  },
  {
    slug: 'acne-studios',
    name: 'Acne Studios',
    originCountry: 'Sweden',
    foundedYear: 1996,
    description:
      'Stockholm fashion house blending Nordic minimalism with playful oversized silhouettes, brushed mohair, and washed denim.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'contemporary',
    popularityScore: 91,
    monogram: 'AS',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://www.acnestudios.com',
    signatureMaterials: ['Brushed Wool', 'Organic Cotton Denim', 'Heavy Jersey'],
    keyCharacteristics: ['oversized', 'boxy silhouette', 'nordic', 'relaxed tailoring', 'neutral palette'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 96 },
      { slug: 'architectural-tailoring', weight: 80 },
      { slug: 'parisian-effortless', weight: 62 },
    ],
    products: [
      {
        name: 'Double-Breasted Wool Trench',
        clothingType: 'Overcoat',
        material: 'Wool Blend',
        mainColors: ['Camel', 'Slate'],
        priceUsd: 920,
        styleNotes: 'Generous lapel proportion with storm welt pockets.',
      },
      {
        name: 'Relaxed Mohair Crewneck',
        clothingType: 'Knitwear',
        material: 'Wool Mohair',
        mainColors: ['Ivory', 'Ash Grey'],
        priceUsd: 490,
        styleNotes: 'Lofty brushed knit with dropped shoulder seams.',
      },
    ],
  },
  {
    slug: 'toteme',
    name: 'Toteme',
    originCountry: 'Sweden',
    foundedYear: 2014,
    description:
      'Stockholm studio focused on a curated uniform of scarf jackets, crisp poplin shirting, and tonal monochrome dressing.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'contemporary',
    popularityScore: 86,
    monogram: 'TT',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://www.toteme.com',
    signatureMaterials: ['Merino Wool', 'Crisp Cotton Poplin', 'Satin Silk'],
    keyCharacteristics: ['clean lines', 'neutral palette', 'nordic', 'refined', 'relaxed tailoring'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 95 },
      { slug: 'quiet-luxury', weight: 89 },
      { slug: 'parisian-effortless', weight: 70 },
    ],
    products: [
      {
        name: 'Embroidered Scarf Wool Jacket',
        clothingType: 'Jacket',
        material: 'Wool',
        mainColors: ['Camel', 'Black'],
        priceUsd: 890,
        styleNotes: 'Signature integrated fringed scarf collar and boxy cut.',
      },
      {
        name: 'Signature Straight Poplin Shirt',
        clothingType: 'Shirt',
        material: 'Cotton Poplin',
        mainColors: ['White', 'Sky'],
        priceUsd: 380,
        styleNotes: 'Crisp elongated cuffs and understated mother-of-pearl buttons.',
      },
    ],
  },
  {
    slug: 'lemaire',
    name: 'Lemaire',
    originCountry: 'France',
    foundedYear: 1991,
    description:
      'Parisian atelier renowned for fluid, lived-in tailoring, earthy mineral hues, and convertible minimalist silhouettes.',
    primaryAesthetic: 'Parisian Effortless',
    priceSegmentSlug: 'luxury',
    popularityScore: 84,
    monogram: 'LM',
    imageUrl: IMG_ATELIER,
    websiteUrl: 'https://www.lemaire.fr',
    signatureMaterials: ['Dry Cotton Gabardine', 'Virgin Wool', 'Nappa Leather'],
    keyCharacteristics: ['fluid drape', 'parisian', 'neutral palette', 'relaxed elegance', 'belted'],
    aesthetics: [
      { slug: 'parisian-effortless', weight: 96 },
      { slug: 'quiet-luxury', weight: 88 },
      { slug: 'architectural-tailoring', weight: 82 },
    ],
    products: [
      {
        name: 'Belted Trench Coat in Dry Gabardine',
        clothingType: 'Overcoat',
        material: 'Cotton Gabardine',
        mainColors: ['Khaki', 'Espresso'],
        priceUsd: 1380,
        styleNotes: 'Softly structured raglan sleeve and storm flap.',
      },
      {
        name: 'Croissant Crossbody Leather Bag',
        clothingType: 'Bag',
        material: 'Nappa Leather',
        mainColors: ['Dark Chocolate', 'Black'],
        priceUsd: 1150,
        styleNotes: 'Ergonomic crescent form with top-stitched panels.',
      },
    ],
  },
  {
    slug: 'rick-owens',
    name: 'Rick Owens',
    originCountry: 'France',
    foundedYear: 1994,
    description:
      'Iconic dark avant-garde label famed for brutalist monochrome proportions, elongated jersey layers, and architectural leather.',
    primaryAesthetic: 'Dark Avant-Garde',
    priceSegmentSlug: 'luxury',
    popularityScore: 93,
    monogram: 'RO',
    imageUrl: IMG_AVANT_GARDE,
    websiteUrl: 'https://www.rickowens.eu',
    signatureMaterials: ['Boiled Wool', 'Heavy Lambskin', 'Fine Cotton Jersey'],
    keyCharacteristics: ['asymmetric', 'draped', 'monochrome', 'black', 'elongated', 'avant-garde'],
    aesthetics: [
      { slug: 'dark-avant-garde', weight: 99 },
      { slug: 'architectural-tailoring', weight: 74 },
    ],
    products: [
      {
        name: 'Asymmetric Draped Wrap Coat',
        clothingType: 'Overcoat',
        material: 'Boiled Wool',
        mainColors: ['Black', 'Dust'],
        priceUsd: 2450,
        styleNotes: 'Waterfall lapel and sculptural diagonal closure.',
      },
      {
        name: 'Bauhaus Pod Cargo Trousers',
        clothingType: 'Trousers',
        material: 'Cotton Twill',
        mainColors: ['Black'],
        priceUsd: 980,
        styleNotes: 'Dropped crotch proportion with zippered utility pockets.',
      },
    ],
  },
  {
    slug: 'arcteryx-veilance',
    name: "Arc'teryx Veilance",
    originCountry: 'Canada',
    foundedYear: 2009,
    description:
      'Ultra-clean technical apparel combining alpine Gore-Tex engineering with stealth architectural minimalism.',
    primaryAesthetic: 'Technical Gorpcore',
    priceSegmentSlug: 'luxury',
    popularityScore: 88,
    monogram: 'AV',
    imageUrl: IMG_TECHWEAR,
    websiteUrl: 'https://veilance.com',
    signatureMaterials: ['3L GORE-TEX', 'Stretch Nylon Ripstop', 'Merino Blend'],
    keyCharacteristics: ['waterproof', 'taped seams', 'shell jacket', 'technical', 'matte finish'],
    aesthetics: [
      { slug: 'technical-gorpcore', weight: 98 },
      { slug: 'architectural-tailoring', weight: 78 },
    ],
    products: [
      {
        name: 'Monitor 3L Storm Shell Coat',
        clothingType: 'Jacket',
        material: 'Technical Nylon',
        mainColors: ['Olive', 'Black'],
        priceUsd: 1100,
        styleNotes: 'Micro-taped seam construction with concealed storm hood.',
      },
      {
        name: 'Convex Articulated Utility Pant',
        clothingType: 'Trousers',
        material: 'Stretch Nylon',
        mainColors: ['Charcoal', 'Black'],
        priceUsd: 420,
        styleNotes: 'Gusseted crotch and laminated zippered hand pockets.',
      },
    ],
  },
  {
    slug: 'carhartt-wip',
    name: 'Carhartt WIP',
    originCountry: 'Germany',
    foundedYear: 1994,
    description:
      'Contemporary European adaptation of heritage American workwear, famed for Dearborn canvas chore coats and carpenter pants.',
    primaryAesthetic: 'Heritage Workwear',
    priceSegmentSlug: 'mid-range',
    popularityScore: 87,
    monogram: 'CW',
    imageUrl: IMG_WORKWEAR,
    websiteUrl: 'https://www.carhartt-wip.com',
    signatureMaterials: ['Dearborn Canvas', '12oz Denim', 'Cotton Ripstop'],
    keyCharacteristics: ['chore jacket', 'canvas', 'utility pockets', 'workwear', 'heavyweight cotton'],
    aesthetics: [
      { slug: 'heritage-workwear', weight: 95 },
      { slug: 'technical-gorpcore', weight: 58 },
      { slug: 'japanese-americana', weight: 72 },
    ],
    products: [
      {
        name: 'Michigan Canvas Chore Coat',
        clothingType: 'Chore Jacket',
        material: 'Cotton Canvas',
        mainColors: ['Indigo', 'Hamilton Brown'],
        priceUsd: 265,
        styleNotes: 'Triple-stitched seams with corduroy collar and four patch pockets.',
      },
      {
        name: 'Double Knee Carpenter Pant',
        clothingType: 'Trousers',
        material: 'Cotton Canvas',
        mainColors: ['Ecru', 'Black'],
        priceUsd: 165,
        styleNotes: 'Reinforced knees with tool pocket and hammer loop.',
      },
    ],
  },
  {
    slug: 'apc',
    name: 'A.P.C.',
    originCountry: 'France',
    foundedYear: 1987,
    description:
      'French minimalist staple celebrated for raw Japanese selvedge denim, crisp shirting, and clean Parisian outerwear.',
    primaryAesthetic: 'Parisian Effortless',
    priceSegmentSlug: 'contemporary',
    popularityScore: 82,
    monogram: 'APC',
    imageUrl: IMG_ATELIER,
    websiteUrl: 'https://www.apc.fr',
    signatureMaterials: ['Raw Selvedge Denim', 'Italian Wool', 'Smooth Calfskin'],
    keyCharacteristics: ['parisian', 'clean lines', 'straight denim', 'classic', 'minimalist'],
    aesthetics: [
      { slug: 'parisian-effortless', weight: 92 },
      { slug: 'scandinavian-minimalism', weight: 75 },
      { slug: 'japanese-americana', weight: 68 },
    ],
    products: [
      {
        name: 'Petit New Standard Raw Denim',
        clothingType: 'Jeans',
        material: 'Selvedge Denim',
        mainColors: ['Indigo'],
        priceUsd: 270,
        styleNotes: 'Unwashed 14.5oz Japanese denim with minimalist five-pocket cut.',
      },
      {
        name: 'Mac Ville Wool Overcoat',
        clothingType: 'Overcoat',
        material: 'Wool',
        mainColors: ['Navy', 'Camel'],
        priceUsd: 680,
        styleNotes: 'Single-breasted Parisian cut with horn buttons.',
      },
    ],
  },

  // Accessible & Independent Alternatives (Lesser-known, lower popularity, better prices)
  {
    slug: 'hope-stockholm',
    name: 'Hope Stockholm',
    originCountry: 'Sweden',
    foundedYear: 2001,
    description:
      'Independent Stockholm tailoring studio delivering oversized Nordic silhouettes, crisp pleated trousers, and architectural coats at mid-range pricing.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'mid-range',
    popularityScore: 38,
    monogram: 'HS',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://hope-sthlm.com',
    signatureMaterials: ['Italian Suiting Wool', 'Crisp Poplin', 'Heavy Cotton Twill'],
    keyCharacteristics: ['oversized', 'relaxed tailoring', 'pleated trousers', 'nordic', 'boxy silhouette'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 95 },
      { slug: 'architectural-tailoring', weight: 89 },
      { slug: 'quiet-luxury', weight: 72 },
    ],
    products: [
      {
        name: 'News Pleated Wide Trousers',
        clothingType: 'Trousers',
        material: 'Wool Blend',
        mainColors: ['Slate', 'Charcoal'],
        priceUsd: 260,
        styleNotes: 'Signature wide-leg cropped drape matching Stockholm runway tailoring.',
      },
      {
        name: 'Area Oversized Trench Coat',
        clothingType: 'Overcoat',
        material: 'Cotton Twill',
        mainColors: ['Camel', 'Stone'],
        priceUsd: 440,
        styleNotes: 'Generous raglan sleeve and minimalist concealed placket.',
      },
    ],
  },
  {
    slug: 'arket',
    name: 'Arket',
    originCountry: 'Sweden',
    foundedYear: 2017,
    description:
      'Nordic design archive creating durable, minimalist wool coats, heavyweight tees, and tonal knitwear with transparent material sourcing.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'accessible',
    popularityScore: 64,
    monogram: 'AK',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://www.arket.com',
    signatureMaterials: ['Recycled Wool', 'Organic Cotton Poplin', 'Merino Knit'],
    keyCharacteristics: ['minimalist', 'clean lines', 'nordic', 'neutral palette', 'wool coat'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 94 },
      { slug: 'quiet-luxury', weight: 80 },
      { slug: 'architectural-tailoring', weight: 74 },
    ],
    products: [
      {
        name: 'Double-Faced Wool Blend Coat',
        clothingType: 'Overcoat',
        material: 'Wool',
        mainColors: ['Camel', 'Black'],
        priceUsd: 259,
        styleNotes: 'Clean unlined hand-finished seams in warm camel.',
      },
      {
        name: 'Pleated Hopsack Trousers',
        clothingType: 'Trousers',
        material: 'Wool Blend',
        mainColors: ['Slate Grey', 'Navy'],
        priceUsd: 139,
        styleNotes: 'Relaxed full-length leg with sharp front press.',
      },
    ],
  },
  {
    slug: 'cos',
    name: 'COS',
    originCountry: 'United Kingdom',
    foundedYear: 2007,
    description:
      'London-based minimalist staple known for sculptural volume, architectural tailoring, and elevated everyday knitwear.',
    primaryAesthetic: 'Architectural Tailoring',
    priceSegmentSlug: 'accessible',
    popularityScore: 74,
    monogram: 'CS',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://www.cos.com',
    signatureMaterials: ['Boiled Merino Wool', 'Mercerized Cotton', 'Tencel'],
    keyCharacteristics: ['architectural', 'structured', 'wide-leg', 'clean lines', 'minimalist tailoring'],
    aesthetics: [
      { slug: 'architectural-tailoring', weight: 94 },
      { slug: 'scandinavian-minimalism', weight: 88 },
      { slug: 'quiet-luxury', weight: 79 },
    ],
    products: [
      {
        name: 'Tailored Wool Trench Coat',
        clothingType: 'Overcoat',
        material: 'Merino Wool',
        mainColors: ['Camel', 'Charcoal'],
        priceUsd: 270,
        styleNotes: 'Sculpted storm flap and elongated silhouette.',
      },
      {
        name: 'Boxy Poplin Atelier Shirt',
        clothingType: 'Shirt',
        material: 'Cotton Poplin',
        mainColors: ['White', 'Ecru'],
        priceUsd: 115,
        styleNotes: 'Architectural sleeve volume with hidden placket.',
      },
    ],
  },
  {
    slug: 'rodebjer',
    name: 'Rodebjer',
    originCountry: 'Sweden',
    foundedYear: 2000,
    description:
      'Cult Swedish independent label offering fluid kaftan coats, relaxed tailoring, and rich tactile jacquards.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'mid-range',
    popularityScore: 34,
    monogram: 'RB',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://www.rodebjer.com',
    signatureMaterials: ['Viscose Crepe', 'Organic Wool', 'Silk Satin'],
    keyCharacteristics: ['fluid drape', 'relaxed tailoring', 'nordic', 'oversized', 'minimalist'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 90 },
      { slug: 'parisian-effortless', weight: 78 },
      { slug: 'quiet-luxury', weight: 76 },
    ],
    products: [
      {
        name: 'Sini Draped Wool Coat',
        clothingType: 'Overcoat',
        material: 'Wool',
        mainColors: ['Oatmeal', 'Black'],
        priceUsd: 460,
        styleNotes: 'Fluid kimono-inspired shoulder and wrap waist.',
      },
      {
        name: 'Sanna Relaxed Suit Trousers',
        clothingType: 'Trousers',
        material: 'Wool Crepe',
        mainColors: ['Slate', 'Ivory'],
        priceUsd: 290,
        styleNotes: 'Softly pleated front with effortless drape.',
      },
    ],
  },
  {
    slug: 'kowtow',
    name: 'Kowtow',
    originCountry: 'New Zealand',
    foundedYear: 2007,
    description:
      'Ethical plastic-free atelier crafting architectural boxy silhouettes exclusively from Fairtrade organic cotton.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'accessible',
    popularityScore: 29,
    monogram: 'KT',
    imageUrl: IMG_SCANDI,
    websiteUrl: 'https://www.kowtowclothing.com',
    signatureMaterials: ['Fairtrade Organic Cotton', 'Heavy Poplin', 'Organic Knit'],
    keyCharacteristics: ['boxy silhouette', 'minimalist', 'clean lines', 'heavyweight cotton', 'neutral palette'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 88 },
      { slug: 'architectural-tailoring', weight: 82 },
      { slug: 'quiet-luxury', weight: 70 },
    ],
    products: [
      {
        name: 'Building Block Trench',
        clothingType: 'Overcoat',
        material: 'Organic Cotton Twill',
        mainColors: ['Camel', 'Black'],
        priceUsd: 265,
        styleNotes: 'Zero-synthetic heavyweight twill coat with clean horn buttons.',
      },
      {
        name: 'Sculpted Barrel Pant',
        clothingType: 'Trousers',
        material: 'Organic Cotton',
        mainColors: ['Ecru', 'Charcoal'],
        priceUsd: 185,
        styleNotes: 'Curved architectural leg with deep utility pockets.',
      },
    ],
  },
  {
    slug: 'asket',
    name: 'Asket',
    originCountry: 'Sweden',
    foundedYear: 2015,
    description:
      'Traceable permanent-collection brand focused on unbranded quiet luxury staples, Scottish cashmere, and Italian merino.',
    primaryAesthetic: 'Quiet Luxury',
    priceSegmentSlug: 'accessible',
    popularityScore: 46,
    monogram: 'AK',
    imageUrl: IMG_QUIET_LUXURY,
    websiteUrl: 'https://www.asket.com',
    signatureMaterials: ['Traceable Cashmere', 'Extra-Fine Merino', 'Egyptian Cotton'],
    keyCharacteristics: ['unbranded', 'elevated basics', 'refined', 'cashmere', 'neutral palette'],
    aesthetics: [
      { slug: 'quiet-luxury', weight: 94 },
      { slug: 'scandinavian-minimalism', weight: 86 },
      { slug: 'parisian-effortless', weight: 65 },
    ],
    products: [
      {
        name: 'The Recycled Cashmere Sweater',
        clothingType: 'Knitwear',
        material: 'Cashmere',
        mainColors: ['Oatmeal', 'Navy'],
        priceUsd: 230,
        styleNotes: 'Zero-logo 12-gauge Italian spun cashmere knit.',
      },
      {
        name: 'The Wool Car Coat',
        clothingType: 'Overcoat',
        material: 'Italian Wool',
        mainColors: ['Camel', 'Charcoal'],
        priceUsd: 350,
        styleNotes: 'Minimalist concealed button placket in recycled Manteco wool.',
      },
    ],
  },
  {
    slug: 'filippa-k',
    name: 'Filippa K',
    originCountry: 'Sweden',
    foundedYear: 1993,
    description:
      'Quietly refined Stockholm house known for timeless wool suiting, silk blouses, and pared-back Scandinavian tailoring.',
    primaryAesthetic: 'Quiet Luxury',
    priceSegmentSlug: 'mid-range',
    popularityScore: 52,
    monogram: 'FK',
    imageUrl: IMG_QUIET_LUXURY,
    websiteUrl: 'https://www.filippa-k.com',
    signatureMaterials: ['Virgin Wool', 'Mulberry Silk', 'Traceable Cashmere'],
    keyCharacteristics: ['unbranded', 'tailored', 'refined', 'neutral palette', 'fluid drape'],
    aesthetics: [
      { slug: 'quiet-luxury', weight: 93 },
      { slug: 'scandinavian-minimalism', weight: 90 },
      { slug: 'architectural-tailoring', weight: 85 },
    ],
    products: [
      {
        name: 'Darcey Double-Breasted Blazer',
        clothingType: 'Blazer',
        material: 'Virgin Wool',
        mainColors: ['Espresso', 'Black'],
        priceUsd: 460,
        styleNotes: 'Softly padded shoulder and fluid unlined drape.',
      },
      {
        name: 'Relaxed Cashmere Rib Crew',
        clothingType: 'Knitwear',
        material: 'Cashmere',
        mainColors: ['Oatmeal', 'Ivory'],
        priceUsd: 340,
        styleNotes: 'Fine ribbed cuff and lofty tactile handfeel.',
      },
    ],
  },
  {
    slug: 'octobre-editions',
    name: 'Octobre Éditions',
    originCountry: 'France',
    foundedYear: 2016,
    description:
      'Parisian sister label to Sézane delivering Italian wool coats, French twill overshirts, and timeless Left Bank staples.',
    primaryAesthetic: 'Parisian Effortless',
    priceSegmentSlug: 'accessible',
    popularityScore: 41,
    monogram: 'OE',
    imageUrl: IMG_ATELIER,
    websiteUrl: 'https://www.octobre-editions.com',
    signatureMaterials: ['Italian Wool', 'Japanese Denim', 'Organic Cotton Poplin'],
    keyCharacteristics: ['parisian', 'classic', 'poplin shirt', 'tailored', 'relaxed elegance'],
    aesthetics: [
      { slug: 'parisian-effortless', weight: 94 },
      { slug: 'quiet-luxury', weight: 76 },
      { slug: 'heritage-workwear', weight: 64 },
    ],
    products: [
      {
        name: 'Will Jacket in Heavy Wool',
        clothingType: 'Jacket',
        material: 'Wool Blend',
        mainColors: ['Camel', 'Olive'],
        priceUsd: 235,
        styleNotes: 'Tailored French overshirt silhouette with corozo buttons.',
      },
      {
        name: 'Jules Tailored Wool Overcoat',
        clothingType: 'Overcoat',
        material: 'Italian Wool',
        mainColors: ['Navy', 'Espresso'],
        priceUsd: 345,
        styleNotes: 'Clean Parisian notch lapel with internal welt pocket.',
      },
    ],
  },
  {
    slug: 'buck-mason',
    name: 'Buck Mason',
    originCountry: 'United States',
    foundedYear: 2013,
    description:
      'California-meets-New York label crafting pared-back cashmere knits, Japanese canvas field jackets, and unbranded tailored essentials.',
    primaryAesthetic: 'Quiet Luxury',
    priceSegmentSlug: 'accessible',
    popularityScore: 49,
    monogram: 'BM',
    imageUrl: IMG_QUIET_LUXURY,
    websiteUrl: 'https://www.buckmason.com',
    signatureMaterials: ['Cashmere', 'Japanese Twill', 'Slub Cotton'],
    keyCharacteristics: ['unbranded', 'elevated basics', 'cashmere', 'classic', 'tailored'],
    aesthetics: [
      { slug: 'quiet-luxury', weight: 86 },
      { slug: 'japanese-americana', weight: 78 },
      { slug: 'parisian-effortless', weight: 65 },
    ],
    products: [
      {
        name: 'Hercules Ribbed Cashmere Sweater',
        clothingType: 'Knitwear',
        material: 'Cashmere',
        mainColors: ['Oatmeal', 'Charcoal'],
        priceUsd: 245,
        styleNotes: 'Heavyweight 5-gauge fisherman rib in soft neutral tones.',
      },
      {
        name: 'Carry-On Soft Structured Blazer',
        clothingType: 'Blazer',
        material: 'Cotton Twill',
        mainColors: ['Navy', 'Stone'],
        priceUsd: 295,
        styleNotes: 'Unstructured Italian-milled twill blazer.',
      },
    ],
  },
  {
    slug: 'colorful-standard',
    name: 'Colorful Standard',
    originCountry: 'Portugal',
    foundedYear: 2017,
    description:
      'Portuguese sustainable basics house producing heavyweight organic cotton sweats and Italian merino knitwear in 50+ tonal shades.',
    primaryAesthetic: 'Scandinavian Minimalism',
    priceSegmentSlug: 'budget',
    popularityScore: 42,
    monogram: 'CD',
    imageUrl: IMG_QUIET_LUXURY,
    websiteUrl: 'https://colorfulstandard.com',
    signatureMaterials: ['Organic Cotton Fleece', 'Extra-Fine Merino Wool'],
    keyCharacteristics: ['minimalist', 'unbranded', 'elevated basics', 'neutral palette', 'heavyweight cotton'],
    aesthetics: [
      { slug: 'scandinavian-minimalism', weight: 86 },
      { slug: 'quiet-luxury', weight: 82 },
    ],
    products: [
      {
        name: 'Merino Wool Classic Crewneck',
        clothingType: 'Knitwear',
        material: 'Merino Wool',
        mainColors: ['Oatmeal', 'Slate'],
        priceUsd: 115,
        styleNotes: 'Clean unbranded knit dyed in tonal earth hues.',
      },
      {
        name: 'Classic Organic Boxy Overshirt',
        clothingType: 'Shirt',
        material: 'Organic Cotton',
        mainColors: ['Ivory', 'Charcoal'],
        priceUsd: 95,
        styleNotes: 'Pre-washed Portuguese twill with zero shrinkage.',
      },
    ],
  },
  {
    slug: 'first-aid-to-the-injured',
    name: 'First Aid to the Injured',
    originCountry: 'Denmark',
    foundedYear: 2012,
    description:
      'Underground Copenhagen label creating dark avant-garde draped knitwear, asymmetric raw-edge coats, and monochrome layers at accessible prices.',
    primaryAesthetic: 'Dark Avant-Garde',
    priceSegmentSlug: 'accessible',
    popularityScore: 22,
    monogram: 'FA',
    imageUrl: IMG_AVANT_GARDE,
    websiteUrl: 'https://firstaidtotheinjured.com',
    signatureMaterials: ['Raw-Edge Cotton Jersey', 'Boiled Wool', 'Modal Blend'],
    keyCharacteristics: ['asymmetric', 'draped', 'monochrome', 'black', 'raw hem', 'avant-garde'],
    aesthetics: [
      { slug: 'dark-avant-garde', weight: 97 },
      { slug: 'scandinavian-minimalism', weight: 70 },
    ],
    products: [
      {
        name: 'Radial Asymmetric Wrap Coat',
        clothingType: 'Overcoat',
        material: 'Boiled Wool',
        mainColors: ['Black', 'Charcoal'],
        priceUsd: 260,
        styleNotes: 'Elongated waterfall front with raw selvedge edges.',
      },
      {
        name: 'Humerus Draped Tunic Top',
        clothingType: 'Top',
        material: 'Organic Jersey',
        mainColors: ['Black', 'Ash'],
        priceUsd: 135,
        styleNotes: 'Twisted seam geometry and elongated thumbhole cuffs.',
      },
    ],
  },
  {
    slug: 'oak-and-fort',
    name: 'Oak + Fort',
    originCountry: 'Canada',
    foundedYear: 2010,
    description:
      'Vancouver architectural label delivering draped monochrome coats, sculptural wide-leg trousers, and quiet minimal staples on a budget.',
    primaryAesthetic: 'Architectural Tailoring',
    priceSegmentSlug: 'budget',
    popularityScore: 47,
    monogram: 'OF',
    imageUrl: IMG_AVANT_GARDE,
    websiteUrl: 'https://www.oakandfort.com',
    signatureMaterials: ['Brushed Wool Blend', 'Fluid Crepe', 'Vegan Leather'],
    keyCharacteristics: ['monochrome', 'draped', 'oversized', 'architectural', 'wide-leg'],
    aesthetics: [
      { slug: 'architectural-tailoring', weight: 88 },
      { slug: 'dark-avant-garde', weight: 78 },
      { slug: 'scandinavian-minimalism', weight: 82 },
    ],
    products: [
      {
        name: 'Wrap-Front Draped Trench Coat',
        clothingType: 'Overcoat',
        material: 'Wool Blend',
        mainColors: ['Black', 'Oatmeal'],
        priceUsd: 128,
        styleNotes: 'Asymmetric storm lapel and fluid belt closure.',
      },
      {
        name: 'Pleated Wide-Leg Tailored Pant',
        clothingType: 'Trousers',
        material: 'Suiting Crepe',
        mainColors: ['Black', 'Slate'],
        priceUsd: 88,
        styleNotes: 'Elongated silhouette with clean blind hem.',
      },
    ],
  },
  {
    slug: 'forme-dexpression',
    name: "Forme d'Expression",
    originCountry: 'Italy',
    foundedYear: 2005,
    description:
      'Artisanal Italian atelier led by Koeun Park, specializing in hand-treated draped wool coats and raw monochrome tailoring.',
    primaryAesthetic: 'Dark Avant-Garde',
    priceSegmentSlug: 'contemporary',
    popularityScore: 26,
    monogram: 'FE',
    imageUrl: IMG_AVANT_GARDE,
    websiteUrl: 'https://formedexpression.com',
    signatureMaterials: ['Garment-Dyed Wool', 'Raw Linen', 'Horsehide Leather'],
    keyCharacteristics: ['asymmetric', 'draped', 'monochrome', 'architectural', 'artisanal'],
    aesthetics: [
      { slug: 'dark-avant-garde', weight: 95 },
      { slug: 'architectural-tailoring', weight: 85 },
    ],
    products: [
      {
        name: 'Double-Layered Draped Atelier Coat',
        clothingType: 'Overcoat',
        material: 'Virgin Wool',
        mainColors: ['Charcoal', 'Black'],
        priceUsd: 840,
        styleNotes: 'Hand-molded shoulder line with asymmetric storm panel.',
      },
    ],
  },
  {
    slug: 'le-laboureur',
    name: 'Le Laboureur',
    originCountry: 'France',
    foundedYear: 1956,
    description:
      'Historic Burgundy workwear maker producing authentic heavyweight moleskin and cotton chore jackets worn by French artisans since 1956.',
    primaryAesthetic: 'Heritage Workwear',
    priceSegmentSlug: 'budget',
    popularityScore: 24,
    monogram: 'LL',
    imageUrl: IMG_WORKWEAR,
    websiteUrl: 'https://www.lelaboureur.fr',
    signatureMaterials: ['French Moleskin', 'Heavyweight Cotton Twill', 'Wool'],
    keyCharacteristics: ['chore jacket', 'moleskin', 'utility pockets', 'indigo', 'workwear', 'heavyweight cotton'],
    aesthetics: [
      { slug: 'heritage-workwear', weight: 98 },
      { slug: 'parisian-effortless', weight: 64 },
    ],
    products: [
      {
        name: 'Authentic French Moleskin Work Jacket',
        clothingType: 'Chore Jacket',
        material: 'Cotton Moleskin',
        mainColors: ['Indigo', 'Ecru'],
        priceUsd: 118,
        styleNotes: 'Dense 400gsm brushed cotton with triple patch pockets.',
      },
      {
        name: 'Carpenter Double-Canvas Pant',
        clothingType: 'Trousers',
        material: 'Cotton Canvas',
        mainColors: ['Ecru', 'Navy'],
        priceUsd: 98,
        styleNotes: 'Classic wide straight cut built for workshop durability.',
      },
    ],
  },
  {
    slug: 'universal-works',
    name: 'Universal Works',
    originCountry: 'United Kingdom',
    foundedYear: 2009,
    description:
      'Nottingham independent menswear studio blending British workwear heritage with relaxed Japanese-inspired tailoring.',
    primaryAesthetic: 'Heritage Workwear',
    priceSegmentSlug: 'mid-range',
    popularityScore: 43,
    monogram: 'UW',
    imageUrl: IMG_WORKWEAR,
    websiteUrl: 'https://universalworks.co.uk',
    signatureMaterials: ['Cotton Twill', 'Corduroy', 'Wool Fleece'],
    keyCharacteristics: ['chore jacket', 'workwear', 'utility pockets', 'twill', 'relaxed tailoring'],
    aesthetics: [
      { slug: 'heritage-workwear', weight: 94 },
      { slug: 'japanese-americana', weight: 82 },
      { slug: 'parisian-effortless', weight: 60 },
    ],
    products: [
      {
        name: 'Bakers Chore Jacket',
        clothingType: 'Chore Jacket',
        material: 'Cotton Twill',
        mainColors: ['Indigo', 'Olive'],
        priceUsd: 245,
        styleNotes: 'Signature British chore coat with internal map pocket.',
      },
      {
        name: 'Fatigue Utility Trouser',
        clothingType: 'Trousers',
        material: 'Cotton Ripstop',
        mainColors: ['Ecru', 'Olive'],
        priceUsd: 185,
        styleNotes: 'Relaxed tapered leg with oversized front patch pockets.',
      },
    ],
  },
  {
    slug: 'stan-ray',
    name: 'Stan Ray',
    originCountry: 'United States',
    foundedYear: 1972,
    description:
      'Family-owned Texas manufacturer crafting authentic painter pants, sateen fatigue trousers, and canvas chore coats under $120.',
    primaryAesthetic: 'Heritage Workwear',
    priceSegmentSlug: 'budget',
    popularityScore: 36,
    monogram: 'SR',
    imageUrl: IMG_WORKWEAR,
    websiteUrl: 'https://www.stanray.com',
    signatureMaterials: ['Cotton Duck Canvas', 'Olive Sateen', 'Hickory Stripe'],
    keyCharacteristics: ['chore jacket', 'canvas', 'carpenter', 'fatigue', 'workwear', 'utility pockets'],
    aesthetics: [
      { slug: 'heritage-workwear', weight: 96 },
      { slug: 'japanese-americana', weight: 84 },
    ],
    products: [
      {
        name: 'OG Painter Carpenter Pant',
        clothingType: 'Trousers',
        material: 'Cotton Canvas',
        mainColors: ['Ecru', 'Stone'],
        priceUsd: 92,
        styleNotes: 'Triple-needle stitched natural drill canvas.',
      },
      {
        name: 'Barn Chore Coat',
        clothingType: 'Chore Jacket',
        material: 'Cotton Duck',
        mainColors: ['Indigo', 'Brown'],
        priceUsd: 125,
        styleNotes: 'Boxy heritage cut with reinforced cuff tabs.',
      },
    ],
  },
  {
    slug: 'orslow',
    name: 'orSlow',
    originCountry: 'Japan',
    foundedYear: 2005,
    description:
      'Kobe studio dedicated to slow-crafted vintage military fatigues, shuttle-loom selvedge denim, and French workwear reproductions.',
    primaryAesthetic: 'Japanese Americana',
    priceSegmentSlug: 'contemporary',
    popularityScore: 58,
    monogram: 'OS',
    imageUrl: IMG_WORKWEAR,
    websiteUrl: 'https://orslow.jp',
    signatureMaterials: ['Japanese Selvedge Denim', 'Reverse Sateen', 'Chambray'],
    keyCharacteristics: ['selvedge', 'fatigue', 'chore jacket', 'americana', 'vintage wash'],
    aesthetics: [
      { slug: 'japanese-americana', weight: 97 },
      { slug: 'heritage-workwear', weight: 91 },
    ],
    products: [
      {
        name: 'US Army Fatigue Trousers',
        clothingType: 'Trousers',
        material: 'Cotton Sateen',
        mainColors: ['Olive', 'Ecru'],
        priceUsd: 285,
        styleNotes: 'Custom-woven reverse sateen that patinates with wear.',
      },
      {
        name: '1950s Coverall Chore Coat',
        clothingType: 'Chore Jacket',
        material: 'Selvedge Denim',
        mainColors: ['Indigo'],
        priceUsd: 410,
        styleNotes: '9oz Japanese neppy denim with raglan sleeves.',
      },
    ],
  },
  {
    slug: 'rains',
    name: 'Rains',
    originCountry: 'Denmark',
    foundedYear: 2012,
    description:
      'Copenhagen outerwear label blending architectural Nordic minimalism with waterproof matte-PU technical shells.',
    primaryAesthetic: 'Technical Gorpcore',
    priceSegmentSlug: 'accessible',
    popularityScore: 66,
    monogram: 'RN',
    imageUrl: IMG_TECHWEAR,
    websiteUrl: 'https://www.rains.com',
    signatureMaterials: ['Waterproof Matte PU', 'Ripstop Nylon'],
    keyCharacteristics: ['waterproof', 'shell jacket', 'matte finish', 'nordic', 'minimalist'],
    aesthetics: [
      { slug: 'technical-gorpcore', weight: 88 },
      { slug: 'scandinavian-minimalism', weight: 84 },
    ],
    products: [
      {
        name: 'Fishtail Waterproof Shell Parka',
        clothingType: 'Jacket',
        material: 'Technical PU',
        mainColors: ['Olive', 'Charcoal'],
        priceUsd: 155,
        styleNotes: 'Ultrasonically welded seams with storm placket.',
      },
      {
        name: 'Rolltop Technical Commuter Pack',
        clothingType: 'Bag',
        material: 'Waterproof Nylon',
        mainColors: ['Black', 'Olive'],
        priceUsd: 120,
        styleNotes: 'Matte minimalist waterproof backpack with carabiner clasp.',
      },
    ],
  },
  {
    slug: 'cayl',
    name: 'CAYL',
    originCountry: 'South Korea',
    foundedYear: 2011,
    description:
      'Independent Seoul technical mountain label delivering articulated ripstop shells, alpine cargo trousers, and subtle gorpcore silhouettes.',
    primaryAesthetic: 'Technical Gorpcore',
    priceSegmentSlug: 'mid-range',
    popularityScore: 28,
    monogram: 'CY',
    imageUrl: IMG_TECHWEAR,
    websiteUrl: 'https://cayl.co.kr',
    signatureMaterials: ['3L Ripstop Nylon', 'Dyneema Grid', 'Schoeller Stretch'],
    keyCharacteristics: ['ripstop', 'waterproof', 'shell jacket', 'cargo', 'gorpcore', 'articulated'],
    aesthetics: [
      { slug: 'technical-gorpcore', weight: 97 },
      { slug: 'architectural-tailoring', weight: 62 },
    ],
    products: [
      {
        name: 'Flow Pertex Shield Shell Jacket',
        clothingType: 'Jacket',
        material: 'Ripstop Nylon',
        mainColors: ['Olive', 'Slate'],
        priceUsd: 380,
        styleNotes: 'Articulated sleeves with taped seams and alpine storm hood.',
      },
      {
        name: 'Strech Nylon Mountain Cargo',
        clothingType: 'Trousers',
        material: 'Stretch Nylon',
        mainColors: ['Charcoal', 'Black'],
        priceUsd: 245,
        styleNotes: 'Integrated webbing belt and zippered thigh pockets.',
      },
    ],
  },
  {
    slug: 'taion',
    name: 'Taion',
    originCountry: 'Japan',
    foundedYear: 2016,
    description:
      'Japanese technical down specialist crafting featherlight ripstop utility liners, military quilted coats, and modular gorpcore layers under $130.',
    primaryAesthetic: 'Technical Gorpcore',
    priceSegmentSlug: 'budget',
    popularityScore: 31,
    monogram: 'TN',
    imageUrl: IMG_TECHWEAR,
    websiteUrl: 'https://taion-wear.jp',
    signatureMaterials: ['Water-Repellent Ripstop Nylon', '800FP Down'],
    keyCharacteristics: ['ripstop', 'technical', 'utility', 'gorpcore', 'matte finish'],
    aesthetics: [
      { slug: 'technical-gorpcore', weight: 90 },
      { slug: 'japanese-americana', weight: 74 },
    ],
    products: [
      {
        name: 'Military Ripstop Down Liner Jacket',
        clothingType: 'Jacket',
        material: 'Ripstop Nylon',
        mainColors: ['Olive', 'Black'],
        priceUsd: 115,
        styleNotes: 'Grid ripstop shell with side-zip ventilation.',
      },
      {
        name: 'City Mountain Utility Down Vest',
        clothingType: 'Vest',
        material: 'Technical Nylon',
        mainColors: ['Charcoal', 'Sage'],
        priceUsd: 85,
        styleNotes: 'Packable matte layering piece with clean snap front.',
      },
    ],
  },
  {
    slug: 'goldwin',
    name: 'Goldwin',
    originCountry: 'Japan',
    foundedYear: 1958,
    description:
      'Architectural Japanese performance house marrying alpine Gore-Tex protection with refined urban tailoring.',
    primaryAesthetic: 'Technical Gorpcore',
    priceSegmentSlug: 'contemporary',
    popularityScore: 62,
    monogram: 'GW',
    imageUrl: IMG_TECHWEAR,
    websiteUrl: 'https://www.goldwin-global.com',
    signatureMaterials: ['Pertex Shield', 'GORE-TEX', 'Kodenshi Fiber'],
    keyCharacteristics: ['waterproof', 'shell jacket', 'technical', 'articulated', 'minimalist'],
    aesthetics: [
      { slug: 'technical-gorpcore', weight: 95 },
      { slug: 'architectural-tailoring', weight: 80 },
      { slug: 'scandinavian-minimalism', weight: 70 },
    ],
    products: [
      {
        name: 'Pertex Equilibrium Shell Parka',
        clothingType: 'Jacket',
        material: 'Technical Nylon',
        mainColors: ['Olive', 'Stone'],
        priceUsd: 540,
        styleNotes: 'Clean concealed chest zips and articulated elbows.',
      },
      {
        name: 'One Tuck Tapered Stretch Pant',
        clothingType: 'Trousers',
        material: 'Stretch Nylon',
        mainColors: ['Charcoal', 'Black'],
        priceUsd: 260,
        styleNotes: 'Tailored pleat aesthetic executed in technical water-repellent twill.',
      },
    ],
  },
  {
    slug: 'and-wander',
    name: 'and wander',
    originCountry: 'Japan',
    foundedYear: 2011,
    description:
      'Tokyo mountain-utility label founded by former Issey Miyake designers, blending reflective technical fabrics with sculptural shapes.',
    primaryAesthetic: 'Technical Gorpcore',
    priceSegmentSlug: 'contemporary',
    popularityScore: 54,
    monogram: 'AW',
    imageUrl: IMG_TECHWEAR,
    websiteUrl: 'https://www.andwander.com',
    signatureMaterials: ['Pertex Ripstop', 'Polartec Alpha', 'Dyneema'],
    keyCharacteristics: ['ripstop', 'cargo', 'gorpcore', 'utility', 'technical'],
    aesthetics: [
      { slug: 'technical-gorpcore', weight: 96 },
      { slug: 'japanese-americana', weight: 65 },
    ],
    products: [
      {
        name: '2.5L Trek Shell Jacket',
        clothingType: 'Jacket',
        material: 'Ripstop Nylon',
        mainColors: ['Olive', 'Charcoal'],
        priceUsd: 590,
        styleNotes: 'Contrast carabiner pocket and reflective stitching.',
      },
    ],
  },
  {
    slug: 'sezane',
    name: 'Sézane',
    originCountry: 'France',
    foundedYear: 2013,
    description:
      'Parisian direct-to-consumer studio offering tailored wool trench coats, silk blouses, and vintage-inspired knitwear.',
    primaryAesthetic: 'Parisian Effortless',
    priceSegmentSlug: 'mid-range',
    popularityScore: 71,
    monogram: 'SZ',
    imageUrl: IMG_ATELIER,
    websiteUrl: 'https://www.sezane.com',
    signatureMaterials: ['Mohair Wool', 'Organic Cotton Poplin', 'Silk'],
    keyCharacteristics: ['parisian', 'trench coat', 'knit cardigan', 'poplin shirt', 'relaxed elegance'],
    aesthetics: [
      { slug: 'parisian-effortless', weight: 95 },
      { slug: 'quiet-luxury', weight: 74 },
    ],
    products: [
      {
        name: 'Scott Cotton Gabardine Trench',
        clothingType: 'Overcoat',
        material: 'Cotton Gabardine',
        mainColors: ['Camel', 'Navy'],
        priceUsd: 335,
        styleNotes: 'Double-breasted Parisian tailoring with tortoiseshell buttons.',
      },
    ],
  },
  {
    slug: 'still-by-hand',
    name: 'Still by Hand',
    originCountry: 'Japan',
    foundedYear: 2009,
    description:
      'Understated Tokyo atelier crafting nuanced everyday workwear, pleated wool trousers, and relaxed chambray shirting.',
    primaryAesthetic: 'Japanese Americana',
    priceSegmentSlug: 'mid-range',
    popularityScore: 25,
    monogram: 'SB',
    imageUrl: IMG_WORKWEAR,
    websiteUrl: 'https://stillbyhand.jp',
    signatureMaterials: ['High-Twist Cotton', 'Milled Wool Flannel', 'Selvedge Twill'],
    keyCharacteristics: ['relaxed tailoring', 'pleated trousers', 'chambray', 'chore jacket', 'unbranded'],
    aesthetics: [
      { slug: 'japanese-americana', weight: 90 },
      { slug: 'quiet-luxury', weight: 82 },
      { slug: 'heritage-workwear', weight: 78 },
    ],
    products: [
      {
        name: 'Garment-Dyed Twill Chore Blouson',
        clothingType: 'Chore Jacket',
        material: 'Cotton Twill',
        mainColors: ['Olive', 'Indigo'],
        priceUsd: 295,
        styleNotes: 'Minimalist concealed placket with boxy Japanese proportion.',
      },
      {
        name: '1-Tuck Relaxed Wool Trousers',
        clothingType: 'Trousers',
        material: 'Wool Flannel',
        mainColors: ['Charcoal', 'Oatmeal'],
        priceUsd: 255,
        styleNotes: 'Softly tapered leg with artisan horn buttons.',
      },
    ],
  },
  {
    slug: 'assembly-new-york',
    name: 'Assembly New York',
    originCountry: 'United States',
    foundedYear: 2008,
    description:
      'Independent Lower East Side atelier producing fluid monochrome coats, raw linen shirting, and pared-back quiet luxury staples.',
    primaryAesthetic: 'Dark Avant-Garde',
    priceSegmentSlug: 'mid-range',
    popularityScore: 27,
    monogram: 'AN',
    imageUrl: IMG_AVANT_GARDE,
    websiteUrl: 'https://assemblynewyork.com',
    signatureMaterials: ['Italian Wool', 'Japanese Linen', 'Heavy Jersey'],
    keyCharacteristics: ['monochrome', 'draped', 'minimalist', 'unbranded', 'relaxed tailoring'],
    aesthetics: [
      { slug: 'dark-avant-garde', weight: 84 },
      { slug: 'architectural-tailoring', weight: 86 },
      { slug: 'quiet-luxury', weight: 80 },
    ],
    products: [
      {
        name: 'Minimalist Raglan Wool Coat',
        clothingType: 'Overcoat',
        material: 'Italian Wool',
        mainColors: ['Black', 'Charcoal'],
        priceUsd: 450,
        styleNotes: 'Generous monochrome drape with deep welt pockets.',
      },
    ],
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ value: existingBrandsCount }] = await db
    .select({ value: count() })
    .from(brands);

  if (existingBrandsCount >= 20) {
    const [{ value: unpopulatedCount }] = await db
      .select({ value: count() })
      .from(products)
      .where(eq(products.silhouette, ''));

    if (unpopulatedCount > 0) {
      await backfillProductVisualMetadata();
    }
    return;
  }

  // Insert or fetch price segments
  const segmentMap = new Map<string, number>();
  for (const seg of SEED_PRICE_SEGMENTS) {
    const [inserted] = await db
      .insert(priceSegments)
      .values(seg)
      .onConflictDoUpdate({
        target: priceSegments.slug,
        set: {
          name: seg.name,
          tierRank: seg.tierRank,
          minPriceUsd: seg.minPriceUsd,
          maxPriceUsd: seg.maxPriceUsd,
          description: seg.description,
        },
      })
      .returning({ id: priceSegments.id, slug: priceSegments.slug });
    segmentMap.set(inserted.slug, inserted.id);
  }

  // Insert or update aesthetics
  const aestheticMap = new Map<string, number>();
  for (const aes of SEED_AESTHETICS) {
    const [inserted] = await db
      .insert(aesthetics)
      .values(aes)
      .onConflictDoUpdate({
        target: aesthetics.slug,
        set: {
          name: aes.name,
          description: aes.description,
          visualImage: aes.visualImage,
          keywords: aes.keywords,
        },
      })
      .returning({ id: aesthetics.id, slug: aesthetics.slug });
    aestheticMap.set(inserted.slug, inserted.id);
  }

  // Insert brands, brand_aesthetics, and products
  for (const b of SEED_BRANDS) {
    const priceSegmentId = segmentMap.get(b.priceSegmentSlug);
    if (!priceSegmentId) continue;

    const [insertedBrand] = await db
      .insert(brands)
      .values({
        slug: b.slug,
        name: b.name,
        originCountry: b.originCountry,
        foundedYear: b.foundedYear,
        description: b.description,
        primaryAesthetic: b.primaryAesthetic,
        priceSegmentId,
        popularityScore: b.popularityScore,
        monogram: b.monogram,
        imageUrl: b.imageUrl,
        websiteUrl: b.websiteUrl,
        signatureMaterials: b.signatureMaterials,
        keyCharacteristics: b.keyCharacteristics,
      })
      .onConflictDoUpdate({
        target: brands.slug,
        set: {
          name: b.name,
          originCountry: b.originCountry,
          foundedYear: b.foundedYear,
          description: b.description,
          primaryAesthetic: b.primaryAesthetic,
          priceSegmentId,
          popularityScore: b.popularityScore,
          monogram: b.monogram,
          imageUrl: b.imageUrl,
          websiteUrl: b.websiteUrl,
          signatureMaterials: b.signatureMaterials,
          keyCharacteristics: b.keyCharacteristics,
        },
      })
      .returning({ id: brands.id });

    for (const link of b.aesthetics) {
      const aestheticId = aestheticMap.get(link.slug);
      if (!aestheticId) continue;
      await db
        .insert(brandAesthetics)
        .values({
          brandId: insertedBrand.id,
          aestheticId,
          affinityWeight: link.weight,
        })
        .onConflictDoUpdate({
          target: [brandAesthetics.brandId, brandAesthetics.aestheticId],
          set: { affinityWeight: link.weight },
        });
    }

    const [{ value: existingProductCount }] = await db
      .select({ value: count() })
      .from(products)
      .where(eq(products.brandId, insertedBrand.id));

    if (existingProductCount === 0) {
      for (const prod of b.products) {
        const meta = deriveProductVisualMetadata(b, prod);
        await db.insert(products).values({
          brandId: insertedBrand.id,
          name: prod.name,
          clothingType: prod.clothingType,
          material: prod.material,
          mainColors: prod.mainColors,
          priceUsd: prod.priceUsd,
          styleNotes: prod.styleNotes,
          imageUrl: meta.imageUrl,
          silhouette: meta.silhouette,
          details: meta.details,
          aestheticTags: meta.aestheticTags,
        });
      }
    }
  }

  await backfillProductVisualMetadata();
}

const VERIFIED_PRODUCT_IMAGES: Record<string, string> = {
  'the-row::Igor Pleated Wool Trousers':
    'https://cdn.shopify.com/s/files/1/0552/0313/5593/files/5629W1973BLKF.jpg?v=1744225925',
  'acne-studios::Double-Breasted Wool Trench':
    'https://cdn.shopify.com/s/files/1/1011/8339/0034/files/ef00496efa138ee09d4fabef51ec2435b0951c20.jpg?v=1788520485',
  'toteme::Embroidered Scarf Wool Jacket':
    'https://toteme.com/cdn/shop/files/TOTEME_ECOM_CARRYOVER_OUTERWEAR_244-WRO918-FB0292-001__EMBROIDERED_SCARF_JACKET_BLACK__1271_A.jpg?v=1793893678&width=1500',
  'toteme::Signature Straight Poplin Shirt':
    'https://toteme.com/cdn/shop/files/TOTEME_ECOM_FW25__SHIRT_CARRY_OVER_213-708-710-100_CAPRI_WHITE_A.jpg?v=1757334239&width=1500',
  'lemaire::Belted Trench Coat in Dry Gabardine':
    'https://cdn.shopify.com/s/files/1/0431/7954/0638/files/OW1267_LF1226_BR532_1_f0da891e-072b-433a-864e-b549dbd86674.jpg?v=1782642947',
  'lemaire::Croissant Crossbody Leather Bag':
    'https://cdn.shopify.com/s/files/1/0431/7954/0638/files/BG0003_LL0018_BK999_1_dd512270-254c-4c86-bf34-4f8e39d7e424.jpg?v=1782642926',
  'rick-owens::Asymmetric Draped Wrap Coat':
    'https://cdn.shopify.com/s/files/1/0655/9278/7001/files/RP02F5642_M_23_01.jpg?v=1794840975',
  "arcteryx-veilance::Monitor 3L Storm Shell Coat":
    'https://www.endclothing.com/cdn/shop/files/yyzcj85e6exs9ru9u1dh.jpg?v=1792659757&width=1600',
  'carhartt-wip::Michigan Canvas Chore Coat':
    'https://cdn.media.amplience.net/i/carhartt_wip/I015261_00E_01-OF-01',
  'carhartt-wip::Double Knee Carpenter Pant':
    'https://cdn.media.amplience.net/i/carhartt_wip/I031501_1C_02-ST-01',
  'apc::Petit New Standard Raw Denim':
    'https://cdn.shopify.com/s/files/1/0900/0973/1459/files/CODBS-M09047_IAI_001.jpg?v=1770890338',
  'apc::Mac Ville Wool Overcoat':
    'https://cdn.shopify.com/s/files/1/0900/0973/1459/files/WOZAA-H01299PIA_00_NOIR.jpg?v=1796662514',
  'hope-stockholm::News Pleated Wide Trousers':
    'https://cdn.shopify.com/s/files/1/0606/7050/9285/files/HOPE-AW24-Flame-Trousers-Black-01.jpg?v=1726733707',
  'hope-stockholm::Area Oversized Trench Coat':
    'https://cdn.shopify.com/s/files/1/0606/7050/9285/files/HOPE-CORE-00496110-Time-Coat-Black-Twill-flat.jpg?v=1752044377',
  'kowtow::Building Block Trench':
    'https://cdn.shopify.com/s/files/1/0053/6592/files/4.5_heritage-trench-coat_13_ecru-denim_grid_1c6fae8b-e3a2-4d42-8ddb-cb0ea246e6a6.jpg?v=1787019261',
  'asket::The Recycled Cashmere Sweater':
    'https://images.asket.com/products/images/76_RCS-MA-LTG-thumbnail-original.jpg?auto=format&q=80&w=1200',
  'asket::The Wool Car Coat':
    'https://images.asket.com/products/images/486_WCT-MC-DKN-thumbnail-original.jpg?auto=format&q=80&w=1200',
  'colorful-standard::Merino Wool Classic Crewneck':
    'https://cdn.shopify.com/s/files/1/0053/5615/9064/files/CS5088_Male_OversizedMerinoWoolCrew-NavyBlue_2_5ece4740-03e9-4ef4-b724-5f4b93628f0b.jpg?v=1746088877',
  'colorful-standard::Classic Organic Boxy Overshirt':
    'https://cdn.shopify.com/s/files/1/0053/5615/9064/files/CS4018_Organic-Corduroy-Boxy-Overshirt_FadedBlack_M_1.jpg?v=1792489968',
  'oak-and-fort::Wrap-Front Draped Trench Coat':
    'https://cdn.shopify.com/s/files/1/0697/9102/3343/files/Coat-10088_Black-12.jpg?v=1776808783',
  'oak-and-fort::Pleated Wide-Leg Tailored Pant':
    'https://cdn.shopify.com/s/files/1/0697/9102/3343/files/Pant-11233_Dark_Heather_Grey-1.jpg?v=1766606738',
  'universal-works::Bakers Chore Jacket':
    'https://cdn.shopify.com/s/files/1/1831/8429/files/00102_twill-navy_1.jpg?v=1788781028',
  'universal-works::Fatigue Utility Trouser':
    'https://cdn.shopify.com/s/files/1/1831/8429/files/00132_twill-light-olive_1.jpg?v=1786465735',
  'stan-ray::OG Painter Carpenter Pant':
    'https://cdn.shopify.com/s/files/1/2425/1015/files/OGPAINTERPANT_NATURALDRILL-1_1_c8120703-9dac-4a3b-85e2-afe2b21dd787.jpg?v=1745417274',
  'orslow::1950s Coverall Chore Coat':
    'https://www.endclothing.com/cdn/shop/files/6455e03608242d675c1b8d7aceba61e2ba2abdb1.jpg?v=1788588114&width=1600',
  'rains::Fishtail Waterproof Shell Parka':
    'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_fishtail_parka_w3_beige_rainwear_women_1_3657f2c2-752d-43b2-bb93-645a5103d838.jpg?v=1796378868',
  'rains::Rolltop Technical Commuter Pack':
    'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_rolltop_rucksack_sleet_everyday_pack_1_c30959bc-b9db-4cef-a3b2-525357fb8d4c.jpg?v=1795087170',
  'taion::Military Ripstop Down Liner Jacket':
    'https://cdn.shopify.com/s/files/1/1011/8339/0034/files/nw5ydsv127kegkpzzd0j.jpg?v=1793117172',
  'and-wander::2.5L Trek Shell Jacket':
    'https://cdn.shopify.com/s/files/1/1011/8339/0034/files/dtgc2p201vg7klf9ja6q.jpg?v=1789990953',
};

const AESTHETIC_NAME_BY_SLUG: Record<string, string> = Object.fromEntries(
  SEED_AESTHETICS.map((a) => [a.slug, a.name]),
);

const DETAIL_PATTERNS: Array<[RegExp, string]> = [
  [/belt|belted/i, 'belted waist'],
  [/double[- ]breasted/i, 'double-breasted'],
  [/single[- ]breasted/i, 'single-breasted'],
  [/pleat/i, 'front pleats'],
  [/storm flap|storm hood|storm welt/i, 'storm flap'],
  [/hood/i, 'hooded'],
  [/corduroy collar/i, 'corduroy collar'],
  [/scarf/i, 'integrated scarf collar'],
  [/patch pocket|tool pocket|thigh pocket|map pocket|utility pocket|chest zip/i, 'utility pockets'],
  [/welt pocket/i, 'welt pockets'],
  [/raglan/i, 'raglan sleeves'],
  [/drop(ped)? shoulder/i, 'dropped shoulders'],
  [/taped seam|welded seam/i, 'taped seams'],
  [/zipper|zip/i, 'zippered hardware'],
  [/horn button|corozo|mother-of-pearl|snap/i, 'button closure'],
  [/concealed placket|hidden placket/i, 'concealed placket'],
  [/waterfall|asymmetric|diagonal/i, 'asymmetric closure'],
  [/triple[- ]stitch|triple[- ]needle/i, 'triple-stitched seams'],
  [/raw.*edge|raw.*hem/i, 'raw edges'],
  [/ribbed|rib/i, 'ribbed trim'],
  [/thumbhole/i, 'thumbhole cuffs'],
  [/hammer loop|reinforced knee|double knee/i, 'reinforced workwear panels'],
  [/carabiner/i, 'carabiner clasp'],
  [/reflective/i, 'reflective stitching'],
  [/packable/i, 'packable'],
];

function deriveProductVisualMetadata(
  brand: SeedBrand,
  prod: SeedBrand['products'][number],
): {
  imageUrl: string | null;
  silhouette: string;
  details: string[];
  aestheticTags: string[];
} {
  const combined = `${prod.name} ${prod.clothingType} ${prod.styleNotes}`.toLowerCase();

  let silhouette = 'relaxed straight';
  if (/oversized|boxy|generous/i.test(combined)) {
    silhouette = 'oversized boxy';
  } else if (/wide[- ]leg|barrel|full[- ]length/i.test(combined)) {
    silhouette = 'wide-leg relaxed';
  } else if (/draped|fluid|waterfall|kimono/i.test(combined)) {
    silhouette = 'elongated draped';
  } else if (/tapered/i.test(combined)) {
    silhouette = 'relaxed tapered';
  } else if (/articulated|gusset/i.test(combined)) {
    silhouette = 'articulated ergonomic';
  } else if (/straight/i.test(combined)) {
    silhouette = 'clean straight-cut';
  } else if (/double[- ]breasted|tailored|structured|sharp|notch lapel/i.test(combined)) {
    silhouette = 'structured tailored';
  } else if (/trench|overcoat|car coat|parka/i.test(combined)) {
    silhouette = 'longline tailored';
  } else if (/chore|coverall|overshirt|liner/i.test(combined)) {
    silhouette = 'boxy utility cut';
  } else if (prod.clothingType === 'Bag') {
    silhouette = /crescent|croissant/i.test(combined) ? 'crescent crossbody' : 'structured commuter pack';
  }

  const details: string[] = [];
  for (const [pattern, label] of DETAIL_PATTERNS) {
    if (pattern.test(combined) && !details.includes(label)) {
      details.push(label);
    }
  }
  if (details.length === 0) {
    details.push(...brand.keyCharacteristics.slice(0, 3));
  }

  const aestheticTags = [
    brand.primaryAesthetic,
    ...brand.aesthetics
      .map((a) => AESTHETIC_NAME_BY_SLUG[a.slug])
      .filter((name): name is string => Boolean(name)),
  ].filter((val, idx, arr) => arr.indexOf(val) === idx);

  const imageUrl = VERIFIED_PRODUCT_IMAGES[`${brand.slug}::${prod.name}`] ?? null;

  return {
    imageUrl,
    silhouette,
    details: details.slice(0, 6),
    aestheticTags,
  };
}

async function backfillProductVisualMetadata(): Promise<void> {
  const existingBrands = await db.select({ id: brands.id, slug: brands.slug }).from(brands);
  const brandIdBySlug = new Map(existingBrands.map((b) => [b.slug, b.id]));

  for (const b of SEED_BRANDS) {
    const brandId = brandIdBySlug.get(b.slug);
    if (!brandId) continue;

    for (const prod of b.products) {
      const meta = deriveProductVisualMetadata(b, prod);
      await db
        .update(products)
        .set({
          imageUrl: meta.imageUrl,
          silhouette: meta.silhouette,
          details: meta.details,
          aestheticTags: meta.aestheticTags,
        })
        .where(and(eq(products.brandId, brandId), eq(products.name, prod.name)));
    }
  }
}
