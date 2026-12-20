# Alternative Fashion Finder

A full-stack SaaS web application that helps fashion enthusiasts discover more affordable, independent labels and matching garments with similar aesthetics to well-known luxury and streetwear brands.

## Core Capabilities

- **Search by Brand**: Enter a benchmark label to find lower-tier or less mainstream alternatives ranked by aesthetic similarity, with strict exclusion of the searched brand.
- **Search by Photo (Product-Level Visual Matching)**: Upload a clothing photo or capture one from your device camera. Gemini Vision extracts garment type, silhouette, colors, material, construction details, and fashion aesthetic, then ranks individual database products and alternative labels.
- **Manual Style Search**: Explore aesthetics, garment types, materials, and structural traits directly.
- **User Accounts, Preferences & Isolation**: Stateless Firebase Authentication paired with PostgreSQL persistence for saved brands and per-user search preferences (`defaultBudgetSlug`, `maxPopularityScore`), enforcing strict ownership verification on user-scoped routes.
- **Role-Based Admin Catalog Management**: Server-enforced `admin` role (`PATCH /api/admin/brands/:id`) for maintaining brand popularity scores and price segments, returning HTTP `403` for standard `user` accounts.

## Architecture Document

- [Architecture Document](./docs/ARCHITECTURE.md) *(placeholder link — add your system diagram and architecture write-up here)*

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose v2 (recommended for one-command launch), **or**
- Node.js 22+ and a PostgreSQL 15+ database (Google Cloud SQL or local PostgreSQL)
- A Gemini API key (`GEMINI_API_KEY`) for photo garment analysis

## Environment Setup

1. Copy the example environment template:

   ```bash
   cp .env.example .env
   ```

2. Fill in `.env` with your local or cloud values (never commit `.env` with real secrets):

   ```env
   GEMINI_API_KEY=your_gemini_api_key
   APP_URL=http://localhost:3000
   SQL_HOST=localhost
   SQL_PORT=5432
   SQL_USER=fashion_user
   SQL_PASSWORD=your_postgres_password
   SQL_DB_NAME=alternative_fashion_finder
   ADMIN_EMAILS=admin@example.com
   ```

## Launch with Docker (Single Command)

Start both PostgreSQL and the production app server on `http://localhost:3000`:

```bash
docker compose up --build
```

The container automatically pushes the Drizzle PostgreSQL schema on boot, seeds the initial fashion catalog on first request, and serves the built React SPA and Express API on port `3000`.

## Local Development (Without Docker)

```bash
npm install
npm run dev
```

## Automated Tests & Verification

Run the automated test suite covering user data isolation, role-based access control, per-user preference isolation, and alternative search logic:

```bash
npm test
```

Run TypeScript type checking and a production frontend build:

```bash
npx tsc --noEmit
npm run build
```
