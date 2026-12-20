import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const priceSegments = pgTable('price_segments', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  tierRank: integer('tier_rank').notNull(),
  minPriceUsd: integer('min_price_usd').notNull(),
  maxPriceUsd: integer('max_price_usd').notNull(),
  description: text('description').notNull(),
});

export const aesthetics = pgTable('aesthetics', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  visualImage: text('visual_image').notNull(),
  keywords: text('keywords').array().notNull(),
});

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  originCountry: text('origin_country').notNull(),
  foundedYear: integer('founded_year').notNull(),
  description: text('description').notNull(),
  primaryAesthetic: text('primary_aesthetic').notNull(),
  priceSegmentId: integer('price_segment_id')
    .references(() => priceSegments.id)
    .notNull(),
  popularityScore: integer('popularity_score').notNull(),
  monogram: text('monogram').notNull(),
  imageUrl: text('image_url').notNull(),
  websiteUrl: text('website_url').notNull(),
  signatureMaterials: text('signature_materials').array().notNull(),
  keyCharacteristics: text('key_characteristics').array().notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const brandAesthetics = pgTable(
  'brand_aesthetics',
  {
    id: serial('id').primaryKey(),
    brandId: integer('brand_id')
      .references(() => brands.id, { onDelete: 'cascade' })
      .notNull(),
    aestheticId: integer('aesthetic_id')
      .references(() => aesthetics.id, { onDelete: 'cascade' })
      .notNull(),
    affinityWeight: integer('affinity_weight').notNull(),
  },
  (table) => [
    uniqueIndex('brand_aesthetic_unique_idx').on(table.brandId, table.aestheticId),
  ],
);

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  brandId: integer('brand_id')
    .references(() => brands.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  clothingType: text('clothing_type').notNull(),
  material: text('material').notNull(),
  mainColors: text('main_colors').array().notNull(),
  priceUsd: integer('price_usd').notNull(),
  styleNotes: text('style_notes').notNull(),
  imageUrl: text('image_url'),
  silhouette: text('silhouette').notNull().default(''),
  details: text('details').array().notNull().default([]),
  aestheticTags: text('aesthetic_tags').array().notNull().default([]),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('user'),
  defaultBudgetSlug: text('default_budget_slug').notNull().default('cheaper'),
  maxPopularityScore: integer('max_popularity_score').notNull().default(100),
  lastActiveAt: timestamp('last_active_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const savedBrands = pgTable(
  'saved_brands',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    brandId: integer('brand_id')
      .references(() => brands.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('user_saved_brand_idx').on(table.userId, table.brandId)],
);

// Drizzle Relations
export const priceSegmentsRelations = relations(priceSegments, ({ many }) => ({
  brands: many(brands),
}));

export const aestheticsRelations = relations(aesthetics, ({ many }) => ({
  brandAesthetics: many(brandAesthetics),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  priceSegment: one(priceSegments, {
    fields: [brands.priceSegmentId],
    references: [priceSegments.id],
  }),
  brandAesthetics: many(brandAesthetics),
  products: many(products),
  savedBy: many(savedBrands),
}));

export const brandAestheticsRelations = relations(brandAesthetics, ({ one }) => ({
  brand: one(brands, {
    fields: [brandAesthetics.brandId],
    references: [brands.id],
  }),
  aesthetic: one(aesthetics, {
    fields: [brandAesthetics.aestheticId],
    references: [aesthetics.id],
  }),
}));

export const productsRelations = relations(products, ({ one }) => ({
  brand: one(brands, {
    fields: [products.brandId],
    references: [brands.id],
  }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  savedBrands: many(savedBrands),
}));

export const savedBrandsRelations = relations(savedBrands, ({ one }) => ({
  user: one(users, {
    fields: [savedBrands.userId],
    references: [users.id],
  }),
  brand: one(brands, {
    fields: [savedBrands.brandId],
    references: [brands.id],
  }),
}));
