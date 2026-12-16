# Courtallam Holidays

[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)
[![Platform: Cloudflare Pages](https://img.shields.io/badge/Platform-Cloudflare%20Pages-orange.svg)](wrangler.toml)

A full-featured travel, accommodation, tour package, and transport booking web application built for **Courtallam Holidays** — helping visitors explore Courtallam and surrounding destinations, book stays and curated packages, and manage operations through an integrated admin portal.

**GitHub Repository:** https://github.com/muthupraveen-26/Courtallam_Holidays

---

## Project Overview

Courtallam Holidays combines a fast, static-first multi-page frontend with serverless edge APIs powered by **Cloudflare Pages Functions**. Visitors can browse hotels, cottages, and rooms, explore holiday and pilgrimage packages (including Sabarimala), book transport, submit custom trip inquiries, complete checkout, and track their booking status. Administrators can manage inventory, bookings, announcements, and generate PDF invoices directly from the admin portal.

---

## Key Features

- **Accommodations & Rooms**: Browse hotels and individual rooms with detailed views, amenities, and pricing (`rooms.html`, `hotel-detail.html`, `room-detail.html`).
- **Tour & Pilgrimage Packages**: Explore curated holiday packages and Sabarimala pilgrimage packages (`packages.html`, `package-detail.html`, `sabarimala.html`).
- **Transport Services**: View available vehicles and transport options (`transport.html`, `transport-detail.html`).
- **Custom Trip Planning**: Submit tailored itinerary requests (`custom-trip.html`).
- **Booking & Checkout**: Complete bookings (`checkout.html`) and track booking status (`booking-status.html`).
- **Admin Portal**: Manage bookings, rooms, packages, transport, and generate PDF invoices (`admin.html`, `tourver-admin-access.html`, `tourver-admin-signup.html`).
- **Serverless Edge API**: Built with Hono on Cloudflare Pages Functions (`functions/api/[[route]].js`) with Cloudflare D1, KV, and R2 integration.

---

## Technology Stack

- **Frontend**: HTML5, CSS3 (`css/`), Vanilla JavaScript (`js/`)
- **Edge API**: Cloudflare Pages Functions (`functions/`) with [Hono](https://hono.dev/)
- **Database**: Cloudflare D1 (SQLite) — schema defined in `d1_schema.sql`
- **Session Storage**: Cloudflare KV (`SESSIONS`)
- **Media & PDF Storage**: Cloudflare R2 (`R2_MEDIA`)
- **PDF Generation**: `pdf-lib` (`functions/api/helpers/invoice.js`)
- **CLI & Tooling**: Wrangler (`wrangler.toml`), npm (`package.json`)

---

## Website Architecture

```text
Browser (HTML/CSS/JS)
   │
   ├── Static Pages (*.html, css/, js/, images/, data/)
   │
   └── /api/* ──▶ Cloudflare Pages Functions (functions/api/[[route]].js)
                     ├── Hono Router & JWT Auth
                     ├── Cloudflare D1 (D1_DB)       — Bookings, Rooms, Packages, Users
                     ├── Cloudflare KV (SESSIONS)    — Admin & User Sessions
                     └── Cloudflare R2 (R2_MEDIA)    — Media Assets & PDF Invoices
```

---

## Project Folder Structure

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
├── css/                  # Stylesheets (main.css, components.css, nav.css)
├── data/                 # Static data files
├── docs/                 # Project documentation & screenshots
│   ├── PROJECT_OVERVIEW.md
│   ├── SETUP_GUIDE.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── SECURITY.md
│   └── screenshots/
├── functions/            # Cloudflare Pages Functions (API & PDF invoice helper)
├── images/               # Public website images and icons
├── js/                   # Frontend JavaScript modules (main.js, data.js, prices.js)
└── *.html                # Public website pages and admin portal
```

---

## Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/muthupraveen-26/Courtallam_Holidays.git
   cd Courtallam_Holidays
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

---

## Local Development

1. **Configure local environment variables**:
   Copy `.env.example` to `.dev.vars` and fill in your local values:
   ```bash
   cp .env.example .dev.vars
   ```

2. **Initialize the local D1 database** (optional, for API testing):
   ```bash
   npx wrangler d1 execute courtallam-db --local --file=./d1_schema.sql
   ```

3. **Start the local development server**:
   ```bash
   npx wrangler pages dev .
   ```

---

## Production Build

This project uses a static-first architecture with `pages_build_output_dir = "."` in `wrangler.toml`. No separate frontend bundling step is required:

```bash
npm run build
```

---

## Environment Configuration

See `.env.example` for required environment variables and secrets:

| Variable | Type | Description |
| :--- | :--- | :--- |
| `JWT_SECRET` | Secret | Secret key for signing authentication JWTs |
| `MASTER_ADMIN_PASSWORD` | Secret | Master admin password for admin access |
| `PUBLIC_R2_URL` | Variable | Public R2 bucket URL for media & PDF delivery |
| `SUPABASE_URL` | Variable | Optional legacy Supabase URL |
| `SUPABASE_SERVICE_KEY` | Secret | Optional legacy Supabase service role key |

---

## Deployment

Deploy directly to **Cloudflare Pages** using Wrangler or GitHub integration. See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for step-by-step instructions.

---

## Security Notes

- Never commit `.env`, `.dev.vars`, API keys, or database credentials.
- Configure production secrets using `wrangler pages secret put` or the Cloudflare Pages Dashboard.
- See [docs/SECURITY.md](docs/SECURITY.md) for full security practices.

---

## Contributing

Contributions are welcome! Please fork the repository, create a feature branch, and submit a pull request with a clear description of your changes.

---

## License

This project is licensed under the **ISC License**. See [LICENSE](LICENSE) for details.
