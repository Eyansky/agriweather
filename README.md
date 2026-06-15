# AgriWeather

Agricultural weather intelligence for Kenyan farmers, built with Next.js 16,
Open-Meteo, and Google Gemini. The interface supports English and Swahili,
metric and imperial units, consent-based location fallback, weather advisories,
and farm-image analysis.

![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![AI mode](https://img.shields.io/badge/public_AI-live-brightgreen)

![AgriWeather dashboard](docs/screenshot.png)

## Product Behavior

- Live current weather, seven-day forecast, and next-24-hour chart from
  Open-Meteo.
- Browser geolocation is attempted first.
- If precise location fails, the user must explicitly consent before their IP
  address is sent to `ipapi.co`.
- Declining IP lookup falls back to Nairobi while manual search remains
  available.
- In `live` mode every visitor gets live Gemini advisories and farm-image
  analysis, rate-limited per client IP.
- In `fixture` mode (used for local development without a key) AI requests
  return clearly labelled, localized samples and spend no Gemini quota.
- Live Gemini failures are returned honestly; they are never disguised as
  successful fixtures.

## Local Setup

Requirements:

- Node.js 20.9 or newer
- npm

```bash
cp .env.example .env.local
npm ci
npm run dev
```

Open <http://localhost:3000>. The committed example uses `AI_MODE=fixture`, so
the application works without a Gemini key.

Run the complete local gate after installing Playwright browsers:

```bash
npx playwright install chromium webkit
npm run validate
```

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `AI_MODE` | Yes | `fixture` or `live`. |
| `GEMINI_API_KEY` | In live mode | Server-only Google AI Studio key. |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.5-flash`. |
| `AI_LIVE_DISABLED` | No | Emergency kill switch for live Gemini calls. |
| `OPEN_METEO_BASE_URL` | No | Forecast API base URL. |
| `GEOCODING_BASE_URL` | No | Geocoding API base URL. |
| `NEXT_PUBLIC_DEFAULT_LAT` | No | Nairobi fallback latitude. |
| `NEXT_PUBLIC_DEFAULT_LON` | No | Nairobi fallback longitude. |

Never commit `.env.local`, `.env.prod`, or the Gemini key; only `.env.example`
is tracked.

### AI Modes

| Mode | AI requests |
| --- | --- |
| `fixture` | Localized sample data, no Gemini key required. |
| `live` | Live Gemini for every visitor, rate-limited per client IP. |

`AI_LIVE_DISABLED=true` blocks all calls that would reach Gemini, returning an
honest "temporarily disabled" response.

## Architecture

```mermaid
flowchart LR
  Browser[Next.js client] --> Routes[App Router API routes]
  Browser -->|only after consent| IP[ipapi.co]
  Routes --> Validation[Zod runtime validation]
  Validation --> Weather[Open-Meteo client]
  Validation --> Access[AI mode, quota]
  Access --> Fixtures[Localized fixtures]
  Access --> Gemini[Google Gemini]
  Weather --> Normalize[Normalized WeatherResponse]
  Fixtures --> UI[English / Swahili UI]
  Gemini --> UI
  Normalize --> UI
```

Key ownership boundaries:

- `lib/server/validation.ts` is the runtime schema source of truth.
- `lib/server/open-meteo.ts` owns upstream weather requests and retries.
- `lib/server/weather.ts` maps raw Open-Meteo data into application types.
- `lib/server/auth.ts` selects fixture/live behavior and derives the per-IP
  rate-limit key.
- `lib/server/rate-limit.ts` applies best-effort fixed-window live-AI quotas.
- `lib/server/gemini.ts` owns Gemini structured generation and retries.
- `lib/client/api.ts` normalizes browser API errors.
- `context/SettingsContext.tsx` owns localized settings and storage policy.

The in-memory quota is intentionally best-effort and per server instance. A
larger production system should replace it with a shared store such as Redis.

## API Contract

### Routes

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/weather` | `GET` | Validated and normalized forecast. |
| `/api/geocode` | `GET` | Localized location search. |
| `/api/insights` | `POST` | Fixture or live weather advisory. |
| `/api/farm-analysis` | `POST` | Fixture or live farm-image analysis. |
| `/api/health` | `GET` | Non-secret deployment configuration status. |

All failures use:

```json
{
  "error": {
    "code": "validation_error",
    "message": "The request contains invalid data",
    "details": {}
  },
  "requestId": "request-id"
}
```

Status conventions:

- `400` invalid input
- `413` oversized request/upload
- `429` live AI quota exhausted, with `Retry-After`
- `502` malformed upstream response
- `503` unavailable or disabled upstream service

Responses never include secrets, stack traces, or full upstream payloads.

## Testing

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build
npm run test:e2e
```

Vitest enforces 100% statements, branches, functions, and lines for every
executable first-party file under `app`, `components`, `context`, and `lib`.

Playwright runs the main workflows on:

- Desktop Chromium
- Mobile Chromium
- Mobile WebKit

External APIs are mocked in automated browser tests. The suite includes
keyboard search, localization, units, fixture AI labelling, farm upload,
consent behavior, console/overflow checks, and Axe scans.

GitHub Actions runs clean install, lint, type checking, 100% coverage, build,
high-severity audit, and the browser matrix. Failure artifacts include
coverage, traces, screenshots, videos, and Playwright reports.

## Deployment

For Vercel:

1. Import the public GitHub repository.
2. Configure the environment variables above.
3. Set `AI_MODE=live`.
4. Add the server-only `GEMINI_API_KEY` and keep `AI_LIVE_DISABLED=false`.
5. Verify `/api/health` without exposing any secret values.
6. Run weather, live-AI advisory, farm upload, mobile, and consent smoke tests.

Because `live` mode serves Gemini to every visitor on your key, watch your
Google AI Studio quota and flip `AI_LIVE_DISABLED=true` if it needs throttling.

The live URL and repository URL should be added here after publication from an
authenticated GitHub/Vercel environment.

## Dependency Audit

`npm audit --audit-level=high` passes. npm currently reports two moderate
PostCSS advisories through Next.js; npm offers only an invalid breaking
downgrade path, so no forced audit rewrite is applied.

## Data Attribution

- Weather: [Open-Meteo](https://open-meteo.com), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- AI: [Google Gemini](https://ai.google.dev).
- Optional IP location: [ipapi.co](https://ipapi.co), called only after
  affirmative user consent.
