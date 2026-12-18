# BlanketRun: rules for AI assistants and teammates

Smart winter donation & distribution platform (hackathon MVP, team of 4). Read `docs/modules.md` before changing anything.

## Non-negotiable
- No AWS services or AWS SDKs (AWS deployment is added later, separately). No paid APIs.
- No fake functionality: every button calls a real API. Unbuilt features return 501 `NOT_IMPLEMENTED` or show the "Not built yet" page, never fake success or hardcoded numbers.
- One Express app (`server/`), one MongoDB replica set, one React app (`client/`). No microservices.
- Deterministic, explainable allocation (`docs/allocation.md`). No ML.
- All config comes from env (`server/.env.example`, `client/.env.example`). Never commit `.env` or secrets.
- Every inventory/bundle state change uses an atomic conditional update. Multi-document changes go through `withTransaction` (`server/src/shared/utils/transaction.js`). Emit events only after commit.
- Response envelope `{ success, data, meta? }` / `{ success: false, error: { code, message, details? } }`. Throw `ApiError(status, code, message)` with codes from `shared/utils/codes.js`.
- zod validates every body; body schemas use `.strict()`.

## Module boundaries
- Backend module = `server/src/modules/<name>/` with `*.model.js`, `*.service.js`, `*.controller.js` (thin), `*.routes.js`, `*.validation.js`, `index.js`.
- Import other modules **only** via their `index.js` or the event bus (`shared/events/eventBus.js`).
- Owners: M1 auth/users/shelters/donations/inventory/needs/seed/shared · M2 analytics + UI kit/layouts/public/donor/shelter pages · M3 allocation · M4 bundles/notifications/volunteer/map.
- Do not edit `server/src/app.js`, `shared/utils/codes.js`, `client/src/App.jsx` or `client/src/layouts/navConfig.js` without M1. Routes and pages already exist: replace the page file or the module's `index.js` stubs.

## Commands
```bash
docker compose up -d            # MongoDB replica set on localhost:27017
cd server && npm run dev        # API on :5000
cd server && npm run seed       # wipe + seed sample data (needs SEED_DEFAULT_PASSWORD)
cd server && npm test           # Jest + in-memory replica set
cd client && npm run dev        # UI on :5173
cd client && npm run build
```

## Windows note
This machine has Smart App Control. In-memory tests are pinned to MongoDB 7.0.14 (`server/package.json` → `config.mongodbMemoryServer`). The client overrides rollup with `@rollup/wasm-node` because native rollup/rolldown binaries are blocked. Keep both settings.
