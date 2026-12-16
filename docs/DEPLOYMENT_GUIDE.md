# Deployment Guide

## Cloudflare Pages Deployment

Courtallam Holidays is configured for **Cloudflare Pages** via `wrangler.toml` (`pages_build_output_dir = "."`).

### 1. Cloudflare Bindings

Ensure the following bindings are configured in `wrangler.toml` or the Cloudflare Pages Dashboard:

- **D1 Database**: `D1_DB` (`courtallam-db`)
- **KV Namespace**: `SESSIONS`
- **R2 Bucket**: `R2_MEDIA` (`courtallam-media`)

### 2. Environment Variables & Secrets

Set production secrets via Wrangler CLI or Cloudflare Dashboard (**Settings > Environment Variables**):

```bash
npx wrangler pages secret put JWT_SECRET
npx wrangler pages secret put MASTER_ADMIN_PASSWORD
```

Set `PUBLIC_R2_URL` to your public R2 bucket domain.

### 3. Deploy

```bash
npx wrangler pages deploy .
```
