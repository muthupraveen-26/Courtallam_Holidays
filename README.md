# Courtallam Holidays

Official public source repository for the **Courtallam Holidays** website — a full-featured travel, accommodation, tour package, and transport booking platform built for Courtallam and surrounding destinations.

## Overview

Courtallam Holidays provides visitors with an interactive web experience to browse hotels, rooms, tour packages, transport options, and special pilgrimage packages (such as Sabarimala), as well as submit custom trip requests, complete bookings, track booking status, and manage operations through an admin portal.

## Main Features

- **Accommodations & Rooms**: Browse hotels and individual rooms with detailed views (`rooms.html`, `hotel-detail.html`, `room-detail.html`).
- **Tour & Pilgrimage Packages**: Explore curated holiday and Sabarimala packages (`packages.html`, `package-detail.html`, `sabarimala.html`).
- **Transport Services**: View available vehicles and transport options (`transport.html`, `transport-detail.html`).
- **Custom Trip & Checkout**: Plan custom itineraries (`custom-trip.html`), complete bookings (`checkout.html`), and check booking status (`booking-status.html`).
- **Admin Portal**: Manage bookings, inventory, announcements, and generate PDF invoices (`admin.html`, `tourver-admin-access.html`).
- **Serverless API**: Powered by Cloudflare Pages Functions (`functions/`) using Hono, Cloudflare D1 (SQLite), KV (`SESSIONS`), and R2 (`R2_MEDIA`) for media and PDF storage.

## Technology Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (`css/`, `js/`)
- **Backend / Edge API**: Cloudflare Pages Functions (`functions/`) with [Hono](https://hono.dev/)
- **Database**: Cloudflare D1 (`d1_schema.sql`)
- **Storage & Sessions**: Cloudflare R2 (`R2_MEDIA`) & Cloudflare KV (`SESSIONS`)
- **PDF Generation**: `pdf-lib`
- **Tooling**: Wrangler CLI (`wrangler.toml`)

## Project Structure

```text
Courtallam-Holidays-Public/
├── .assetsignore
├── .env.example
├── .gitignore
├── LICENSE
├── README.md
├── d1_schema.sql
├── package.json
├── package-lock.json
├── wrangler.toml
├── css/                  # Stylesheets
├── data/                 # Static data files
├── docs/                 # Project documentation
│   ├── PROJECT_OVERVIEW.md
│   └── SETUP_GUIDE.md
├── functions/            # Cloudflare Pages Functions (API & helpers)
├── images/               # Public website images and icons
├── js/                   # Frontend JavaScript modules
└── *.html                # Website pages and admin portal
```

## Installation & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.dev.vars` for local Wrangler development and fill in your own values:
   ```bash
   cp .env.example .dev.vars
   ```

3. **Run locally with Wrangler**:
   ```bash
   npx wrangler pages dev .
   ```

## Deployment

This project is configured for **Cloudflare Pages** via `wrangler.toml`:
- Set `pages_build_output_dir = "."`
- Bind your Cloudflare D1 database (`D1_DB`), KV namespace (`SESSIONS`), and R2 bucket (`R2_MEDIA`) in `wrangler.toml` or the Cloudflare Dashboard.
- Configure secrets (`JWT_SECRET`, `MASTER_ADMIN_PASSWORD`) in the Cloudflare Pages Dashboard or via `wrangler pages secret put`.

## Contributing

Contributions are welcome. Please fork the repository, create a feature branch, and submit a pull request with clear descriptions of your changes.

## License

This project is licensed under the **ISC License**. See [LICENSE](LICENSE) for details.
