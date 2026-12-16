# Project Overview

## Architecture

Courtallam Holidays is a static-first web application paired with Cloudflare Pages Functions for dynamic API endpoints.

- **Static Frontend**: Multi-page HTML/CSS/JS architecture served directly from the root directory.
- **Edge API (`functions/`)**: Hono-based router handling bookings, authentication, admin operations, and PDF invoice generation (`pdf-lib`).
- **Persistence**:
  - **Cloudflare D1**: Relational database defined in `d1_schema.sql`.
  - **Cloudflare KV**: Session storage (`SESSIONS`).
  - **Cloudflare R2**: Media assets and generated invoice PDFs (`R2_MEDIA`).
