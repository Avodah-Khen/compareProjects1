# Architecture reference

Detail moved out of the root `CLAUDE.md` to keep per-session context small. Read the relevant section when a task touches that area. The non-negotiable rules stay in `CLAUDE.md`.

## Dual authentication systems

Two parallel, non-interchangeable auth systems:

- **Customers** use **Firebase Auth**. `backend/middleware/protectCustomer.js` verifies Firebase ID tokens with `firebase-admin` (`backend/config/firebaseAdmin.js`), loads the `Customer` by `firebaseUid`, and sets `req.customer`. Frontend state: `frontend-vite/src/contexts/AuthContext.jsx` and `frontend-vite/src/config/firebase.js`.
- **Developers/Admins** use a **self-issued JWT** in an HTTP-only cookie (Bearer header fallback for API clients). `backend/middleware/protect.js` verifies it, loads the `User`, and sets `req.user`. Admin-only routes add `isAdmin.js`; developer-only routes add `isDeveloper.js`. `User.role` is `'developer'` or `'admin'`; `'user'` is the legacy name for `'developer'` and stays valid until `backend/scripts/migrateRoles.js` has run in production, so `isDeveloper` and the frontend `DEVELOPER_ROLES` accept both. There is no public signup: an admin creates developer accounts in the dashboard (`/api/admin/developers`, `services/developerAccountService.js`), and admin accounts are created only with `npm run create-user`. The mobile app signs developers in with the same `POST /api/auth/login`: for `X-Client: mobile` the token comes in the answer instead of the cookie, and the app sends it as a Bearer header.

Pick `protect` vs `protectCustomer` by user type. They populate different `req` fields.

## Roles and listings (owner / agent / developer)

- **Owner is not an account.** Every Firebase customer may post their own property (`listedBy: 'owner'`) once they have a verified email or a phone number proven by OTP sign-in (`phoneVerified`). An **agent** is a customer whose `Customer.agent.status` is `'approved'`. Agent status is set only at `/agent-signup` (`firebase-signup` with `agentApplication`, new accounts only); a `'none'` customer can never become an agent, and `POST /api/customers/agent-application` is re-apply-after-rejection only. An admin approves via `/api/admin/agents` (verified email required). Agents can't post until approved (`listedBy: 'agent'`). Developers' listings get `listedBy: 'developer'`.
- `Property.userId` + `Property.ownerModel` (`'User'` | `'Customer'`) identify the poster.
- All listing ownership goes through `backend/middleware/listingOwner.js`: `developerListingOwner` / `customerListingOwner` set `req.listingOwner`, `customerCanPost` gates customer create/update, and queries filter with `ownerFilter(req.listingOwner)` (matches userId AND ownerModel). The CRUD handlers in `propertyController.js` serve both `/api/properties/*` (developers) and `/api/customers/listings` (owners/agents).
- Customer-facing endpoints live under `/api/customers/` because `frontend-vite/src/api/api.js` only attaches the Firebase token to URLs outside `/api/properties/`, `/api/auth/` and `/api/admin/`.
- Only developer listings get a `projectKey` (project-card grouping); owner/agent listings never join a developer's project.
- `/api/customers/listings` is mounted only when `ENABLE_CUSTOMER_LISTINGS=true` (frontend: `VITE_ENABLE_CUSTOMER_LISTINGS`).
- Frontend dashboards share `src/features/listings/hooks/useMyListings.js`.

## Backend request flow and data stores

`backend/server.js`: env (`dotenv`) → **two databases**: MongoDB "comparedb" via `mongoose.connect` (properties, customers, users) and **Postgres via Prisma** (`backend/config/prisma.js`, connected by `connectPrisma()`) for leads/CRM → Express with CORS (credentials on, origin from `REACT_APP_FRONTEND_URL`) → routes under `/api/*` (`backend/routes/*.js`, one router per domain) → controllers → `backend/services/` → models (Mongoose in `backend/models/`, Prisma schema at `backend/prisma/schema.prisma`). Errors go through `middleware/errorMiddleware.js`; logging via `middleware/requestLogger.js` and `utils/logger.js` (Winston). Routes are thin; logic lives in controllers and services.

**CRM has moved out:** the CRM now lives in its own repo (`compare-crm`), which owns the Postgres schema and migrations. This repo keeps only public lead intake plus a schema copy; the old internal CRM code has been removed from this repo.

**Leads/CRM split:** public lead intake (`routes/leadRoutes.js` → `controllers/leadController.js`, `/api/leads`) writes the Postgres `Lead`/`Enquiry` tables via Prisma. The internal CRM (staff login, lead routing) is the separate `compare-crm` app, which reads the same tables; this repo has no `/api/crm/*`.

## Search pipeline

`backend/services/searchService.js`: the home page suggestions (`runSearch`, `/api/properties/search`) are the listing page's first results for the same words: both use `resolveListingSearch()` and the grouping/order in `constants/listingGroups.js`. Suggestions have a `NodeCache` layer (120s TTL). Query parsing (property type, price with lakh/crore, location) is centralized in `buildSearchIntent()` so a future move to Atlas Search only replaces execution. Don't bypass `buildSearchIntent`/`sanitiseQuery`; extend them. `backend/services/locationSearchService.js` uses a similar layered/cached pattern for State → City → Locality.

**Home rows (admin picks by location).** Admins choose listings for the Home rows in the dashboard's Home page tab (`features/admin/home/`, `/api/admin/home-picks`, model `HomePicks`: one ordered list per row, city and optional area). `backend/services/homeRowService.js` builds each row: running picks for the visitor's area (`?area=`, the title of their detected or chosen place), then the city's picks, then the automatic listings. Featured fills with listings in the visitor's area (then the wider area, then about 5 km around when their position is known), one per project, and only then with the city's `featured: true` listings. "Bandra" covers "Bandra West" (`areaPattern`). Picks that aren't approved or for sale are skipped when read, so nothing has to clean them up.

In `resolveListingSearch()`, a word that names a listing, place or developer is not looked up in descriptions, and a word no approved listing contains goes to `spellingService.js`, which corrects it, offers suggestions or names a real area without listings (`spelling` in the response). Real places are never corrected; they come from `constants/cityAreas.json`, a copy of the frontend's `cityAreas.json` (after changing that, run `node scripts/syncAreaNames.js`; a test checks they match).

**After the last result.** `GET /api/properties/nearby` takes the same query as the listing and returns the areas around the searched place, which filter to change when few homes match, and with `list=1` the homes in those areas, nearest first (`services/nearbyAreaService.js`, `relaxFilters.js`; frontend `features/nearby/`). Area alerts (`/api/customers/area-alerts`, `services/areaAlertService.js`) are sent when an admin approves a listing for the first time, so listings imported straight into Mongo don't trigger them.

## Shortlist

A customer's hearts are ids on the Mongo customer. A visitor's are ids in the browser (`localStorage.guestShortlist`, `utils/guestShortlist.js`); their cards come from the public, read-only `POST /api/properties/shortlist` and are shown at `/shortlist`. At login `CustomerActivityContext` sends them to `POST /api/customerActivity/hearts`, which only adds, and clears the browser's copy once that succeeds. The context's `activityReady` stays false for visitors because `CompareSync` waits on it for the account's data; use `heartsReady` for "the shortlist is loaded".

## Frontend structure

`frontend-vite/src/` is feature-first:
- `features/`: admin, compare, customer-dashboard, developer-dashboard, listings (shared listing cards/grid and `useMyListings`), properties, property-details, property-filters, search (each owns its components/hooks/logic)
- `pages/`: route-level components, one directory per route area
- `shared/`: cross-feature UI (Header, Footer, NavigationBar, CompareBar, Popups, ErrorBoundary, skeletons)
- `contexts/`: `AuthContext` (Firebase customer), `CityContext`, `CompareContext`, `CustomerActivityContext`
- `hooks/`, `utils/`, `database/`, `config/`, `api/`, `components/`, `layouts/`: cross-cutting helpers; `config/firebase.js` is the Firebase client init

Vite proxies `/api` to `http://localhost:5000` in dev and deliberately has no `manualChunks` (a prior attempt caused "cannot access before initialization" circular-chunk errors with MUI icons and React). Tests use Vitest + jsdom + React Testing Library; global setup is `src/test/setup.js`, and `resolve.conditions: [...defaultClientConditions]` (Vite's defaults, which include `browser`) makes the Firebase SDK resolve its browser build. Don't set it back to `["browser"]`: since Vite 6 a custom list replaces the defaults, which drops `module` and `development|production`.

## Commands not obvious from package.json

- `npm run delete-customer -- --email x [--apply]` (backend): erases a customer/agent (Firebase + Mongo + their leads); dry run unless `--apply`.
- Backend `postinstall` runs `prisma generate`; required before Prisma Client works. It reads `DIRECT_URL`, so set it (any placeholder) even for `npm ci`.
- CI also replays `backend/prisma/migrations` on a throwaway Postgres and fails if `schema.prisma` has drifted from them. Do NOT run `npx prisma migrate dev` (or `migrate reset` / `db push`) in this repo: the shared database has more migrations than this repo knows, so Prisma would offer to wipe it. Schema changes are made and migrated in `compare-crm`; then sync the schema copy and migrations here.
- Real backend tests live in `backend/fakeTests/*.test.js` (the folder name is misleading).
- Single test file: `npx vitest run path/to/file.test.js`.
- Frontend build/test needs `VITE_FIREBASE_*` env vars (dummy values fine); see `.github/workflows/ci-cd.yml`.
