# Security Policy & Guidelines

## Secret Management

- **Never commit** `.env`, `.dev.vars`, `*.key`, `*.pem`, or `secrets.*` files.
- Use `.env.example` as a template with placeholder values only.
- In production, store `JWT_SECRET`, `MASTER_ADMIN_PASSWORD`, and any service keys exclusively in Cloudflare Pages Secrets.

## Authentication

- Admin and user authentication tokens are signed with `JWT_SECRET` via `functions/api/[[route]].js`.
- Session state is stored in Cloudflare KV (`SESSIONS`).

## Reporting Security Issues

If you discover a security vulnerability, please report it privately to the repository maintainer rather than opening a public issue.
