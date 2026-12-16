# Setup Guide

## Prerequisites

- Node.js (v18+ recommended)
- npm
- Cloudflare Wrangler CLI (`npx wrangler`)

## Steps

1. Install npm packages:
   ```bash
   npm install
   ```
2. Create `.dev.vars` from `.env.example` and provide local values for `JWT_SECRET`, `MASTER_ADMIN_PASSWORD`, and `PUBLIC_R2_URL`.
3. Initialize local D1 database schema:
   ```bash
   npx wrangler d1 execute courtallam-db --local --file=./d1_schema.sql
   ```
4. Start the local development server:
   ```bash
   npx wrangler pages dev .
   ```
