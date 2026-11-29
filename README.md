# promptGampang

A storefront for AI prompts and prompt packs. Buyers browse, pay in rupiah through Mayar (QRIS, virtual accounts, e-wallets), and get the prompt text or a zip download in their library the moment the payment clears. The owner adds products and uploads packs from a built-in admin page.

One Cloudflare Worker serves the React storefront and the API on the same origin.

## Stack

- **Worker:** Hono 4 on Cloudflare Workers, Zod 4 validation, a cron trigger that closes stale invoices
- **Data:** Cloudflare D1 with Drizzle ORM; pack files in R2, streamed through the Worker
- **Auth:** Better Auth with emailed sign-in links (Resend) and optional Google sign-in; no passwords stored; rate limits kept in D1 so they hold across isolates
- **Payments:** Mayar Headless API V2 invoices and the `payment.received` webhook
- **Storefront:** React 19, React Router 7, Tailwind CSS 4, Vite with the Cloudflare plugin
- **Quality:** strict TypeScript, Biome, Vitest running inside workerd against a real D1

## How payments stay safe

Mayar does not sign its webhooks, so the payload is never trusted.

1. The webhook URL carries a long secret path segment, so random requests get a 404.
2. The handler re-reads the transaction from Mayar's API with the shop's key and grants access only when Mayar itself reports it paid for at least the order amount.
3. The order, the purchase and the event log are written in one D1 batch, and duplicate deliveries are answered without another API call.

Downloads use a five-minute HMAC-signed link. Every download re-checks that the buyer still owns the product, is logged, and is capped at 30 an hour per buyer.

## Develop

Requires Node 24 and pnpm.

```sh
pnpm install
cp .dev.vars.example .dev.vars        # fill in the secrets; a Mayar sandbox key from web.mayar.io
pnpm cf-typegen
pnpm db:migrate:local
pnpm db:seed:local                    # three sample products
pnpm dev                              # http://localhost:5173
```

Without `RESEND_API_KEY`, sign-in links print to the dev console. Put your own email in `ADMIN_EMAILS` to open `/admin`.

```sh
pnpm check                            # TypeScript, Biome and the Vitest suite
```

## Deploy

1. `pnpm exec wrangler d1 create promptgampang --location=apac` and paste the `database_id` into `wrangler.jsonc`.
2. `pnpm exec wrangler r2 bucket create promptgampang-files`.
3. Set `APP_URL` and `EMAIL_FROM` in `wrangler.jsonc`, then `wrangler secret put` each secret listed in `.dev.vars.example`.
4. For Google sign-in, create an OAuth client with the redirect `https://<your-domain>/api/auth/callback/google`.
5. `pnpm db:migrate:remote`, then `pnpm deploy`.
6. In Mayar (sandbox first), set the webhook URL to `https://<your-domain>/webhooks/mayar/<MAYAR_WEBHOOK_PATH_SECRET>` and send a test.
7. Switch `MAYAR_API_BASE` to `https://api.mayar.id/hl/v2` for production.

## Layout

- `src/worker`: Hono routes (`catalog`, `checkout`, `library`, `webhook`, `admin`), Better Auth config, Drizzle schema, Mayar client, signed downloads
- `src/client`: React storefront, library and admin pages
- `migrations`: D1 SQL migrations (`pnpm db:generate` after schema changes)
- `tests`: Vitest integration tests against the Worker and D1

## Licence

© 2026 Auzan. All rights reserved.

This code is public so it can be seen as part of my portfolio. You may read it, but you may not copy, modify, distribute or use it, in whole or in part, without my written permission.
