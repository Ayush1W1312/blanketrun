# BlanketRun

**Every Blanket Counts. Every Need Matters.**

<img width="952" height="468" alt="image" src="https://github.com/user-attachments/assets/414883ee-85b4-4320-9235-9ec9de01a162" />

<img width="556" height="442" alt="image" src="https://github.com/user-attachments/assets/7993fa47-bf57-48c8-90da-7fbb6d23284b" />


A transparent, need-based winter donation and distribution platform. It tracks donations from donor to shelter: verified inventory, explainable allocation, double-claim-proof reservations, QR-verified pickup and a delivery confirmed by the shelter's own one-time code.

> **Build status: all 5 phases complete.** Auth, roles, shelters, donations, inventory with an audit ledger, shelter needs (including the Hinglish message parser), the explainable allocation engine (weather-aware, transactional approval that creates reserved bundles), volunteer delivery with signed-QR pickup and shelter OTP confirmation, notifications, the donor timeline, the admin map, live analytics and the public impact page work end to end. See [Roadmap](#roadmap).

## Problem

In winter, shelters run short of blankets and warm clothing while donations sit untracked. Real needs are unknown, some shelters get too much while others get nothing, stock gets promised twice, and donors never learn where their items went.

## Solution

Donation → admin verification → inventory → shelter needs → explainable allocation (admin approves) → atomic reservation into bundles → volunteer pickup with signed QR → shelter-confirmed delivery (OTP) → inventory and needs update automatically → donor sees the full timeline. While a bundle is on the road the volunteer can share their live location, which the shelter, the donors of those items and admins can follow on a map until delivery is confirmed.

Four roles: **Donor**, **Admin**, **Shelter**, **Volunteer**.

## ✨ The moment donors remember: "Your donation is never wasted"

Most donation apps stop at "received". BlanketRun closes the loop: when the NGO actually hands the items out, the donor gets a real email with a photo of that handover.

1. The NGO confirms it received the items.
2. A **Mark distributed** button appears. The NGO ticks "these items were handed out" and can add a photo of the distribution and a short note.
3. The donor immediately gets an email: **"Thank you for your donation, {full name}!"**, the NGO's own photo shown inline, the NGO's note, and a heartfelt message from BlanketRun: *"Your donation is never wasted. Every item you give reaches someone who needs it…"*
4. No photo from the NGO? The email still goes out, with a picture from a real winter distribution (picked from the repo's `images/` folder), and the caption says honestly that it is a sample picture.

Why it matters:
- **Proof, not promises.** The donor sees where their jackets went, so they trust the platform and give again.
- **Honest by design.** The NGO sees whether the email was sent, failed (with a **Retry email** button) or is not set up. The donor's page only says "we emailed you" when the email really went out.
- **Safe in demos.** Outside production, `EMAIL_TEST_RECIPIENT` sends every email to one test inbox, so seed accounts with fake addresses never bounce.
- **Free.** It uses SendGrid's free tier over plain HTTPS (no SDK). Without a key, everything else keeps working and the NGO is told no email was sent.

## What's new: NGO pickups and discovery

- **Volunteers accept or decline NGO pickups.** An assigned volunteer must **Accept** before they see the donor's exact address or can collect. **Decline** needs a reason and a short note. The offer goes back to the NGO, which sees the reason and the note, and the donor gets a neutral update.
- **Live location for NGO pickups.** After accepting, a volunteer can share their live location on direct-offer pickups too, not only allocation bundles. The NGO, the donor and admins follow it on the map.
- **Any search radius.** Donors type any distance from 1 to 500 km when finding NGOs (with quick picks and "Any distance"), instead of fixed 5/10/25/50 km.

## Tech stack

- **Backend:** Node.js 20+, Express, MongoDB (replica set) + Mongoose, zod, JWT, bcryptjs, helmet, cors, express-rate-limit, qrcode, nanoid
- **Frontend:** React + Vite, React Router, Tailwind CSS v4, Axios, Recharts, react-leaflet + OpenStreetMap, html5-qrcode, lucide-react
- **Tests:** Jest, Supertest, mongodb-memory-server (in-memory **replica set**, so transactions are tested for real)
- **External:** Open-Meteo forecast API (free, no key), used from Phase 3

## Architecture

```
React (Vite)  ──REST + JWT──▶  Express API (one app)  ──▶  MongoDB replica set
                                ├─ modules/auth, users, shelters, donations, inventory, needs   (M1)
                                ├─ modules/allocation                                          (M3)
                                ├─ modules/bundles, notifications                              (M4)
                                ├─ modules/analytics                                           (M2)
                                ├─ modules/tracking (live location, Server-Sent Events)
                                └─ shared/ (middleware, errors, transactions, event bus)
```

Modules talk only through each other's `index.js` exports and an in-process event bus. Details: [docs/modules.md](docs/modules.md) · [docs/api.md](docs/api.md) · [docs/database.md](docs/database.md) · [docs/allocation.md](docs/allocation.md).

## Setup

Prerequisites: Node.js 20+, and **either** Docker, a free MongoDB Atlas cluster, **or nothing else** (see "No Docker?" below).

```bash
# 1. Database (single-node replica set on localhost:27017)
docker compose up -d
#    No Docker? `cd server && node local-mongo.cjs` runs a real MongoDB 7 replica set
#    on 127.0.0.1:27017 (downloaded once by mongodb-memory-server; data kept in
#    server/.mongo-data). Then use MONGO_URI=mongodb://127.0.0.1:27017/blanketrun?replicaSet=rs0
#    Port 27017 already taken (e.g. a local MongoDB service)? Create a root .env with
#    MONGO_HOST_PORT=27019 and in server/.env use
#    MONGO_URI=mongodb://localhost:27019/blanketrun?directConnection=true

# 2. API
cd server
cp .env.example .env        # then fill JWT_SECRET, QR_SECRET, SEED_DEFAULT_PASSWORD
npm install
npm run seed                # wipes and recreates sample data
npm run dev                 # http://localhost:5000/api/health

# 3. Web app (new terminal)
cd client
cp .env.example .env        # optional: dev calls /api through the Vite proxy
npm install
npm run dev                 # http://localhost:5173

# 4. Optional: end-to-end smoke check against the running stack (after a fresh seed)
node scripts/smoke-e2e.mjs  # 39 checks: health, CORS, logins, 7-step lifecycle, certificate, escalation, NGO/volunteer/admin rules
```

**Ports:** MongoDB 27017 · API 5000 (`/health`, `/api/health`: 200 when the database is connected, 503 otherwise) · web app 5173 (proxies `/api` to the API).

**Several roles at once:** a browser profile holds one session (the token is in `localStorage`; if another tab logs in as someone else, open tabs follow it instead of mixing roles). To test Donor, NGO, Volunteer and Admin side by side, use a separate browser profile or private/Incognito window per role.

**Live location:** "Use my live location" needs `localhost` or HTTPS. Phones on your Wi-Fi opening `http://<LAN-IP>:5173` cannot share location: use the city / area / PIN search or drop a pin instead. Map tiles and place search come from OpenStreetMap (free, no key).

Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

### Environment variables (server)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `MONGO_URI` | yes | | Replica-set connection string |
| `JWT_SECRET` | yes | | ≥ 32 chars. Signs login tokens |
| `QR_SECRET` | yes | | ≥ 32 chars, different from `JWT_SECRET`. Signs pickup QR codes |
| `CLIENT_URL` | | `http://localhost:5173` | Allowed CORS origin(s), comma separated |
| `PORT` | | `5000` | API port |
| `JWT_EXPIRES_IN` | | `1d` | Login session length |
| `QR_TOKEN_TTL_HOURS` | | `24` | Pickup QR expiry |
| `DELIVERY_OTP_TTL_MINUTES` | | `120` | Delivery code expiry |
| `WEATHER_MODE` | | `live` | `live` or `off` (cold-wave boost) |
| `SEED_DEFAULT_PASSWORD` | for seeding | | Password for all seeded accounts. Outside production, if it is unset, `npm run seed` generates a one-off random password and prints it once; production refuses to seed without it |
| `COLLECTION_CENTRE_NAME` / `_LAT` / `_LNG` | | New Delhi | Map marker and pickup point |
| `TRACKING_STALE_SECONDS` | | `90` | A shared location older than this shows as "last seen", not live |
| `OFFER_SWEEP_SECONDS` | | `300` | How often missed direct-offer collection windows are checked (0 = off) |
| `NGO_VERIFICATION_REQUIRED` | | `false` | `false`: donors find and offer to NGOs without waiting for an admin (unverified ones are labelled, admin-declined ones hidden). `true`: verified NGOs only |
| `ANALYTICS_TZ` | | `Asia/Kolkata` | Time zone for analytics days |
| `SENDGRID_API_KEY` | | | SendGrid API key for the donor's thank-you email after an NGO marks a donation distributed. Empty: no email is sent and the NGO is told so |
| `EMAIL_FROM` / `EMAIL_FROM_NAME` | with the key | / `BlanketRun` | Sender; `EMAIL_FROM` must be a verified sender in SendGrid |
| `DEFAULT_PHOTOS_DIR` | | `<repo>/images` | Default thank-you photos (one picked at random when the NGO adds none) |
| `EMAIL_TEST_RECIPIENT` | | | Development only: every email goes to this inbox instead (seed accounts have fake addresses). Ignored in production |

The API refuses to start if a required variable is missing or invalid.

## Seed accounts (sample data)

`npm run seed` wipes the database and creates clearly labelled sample data (`[Seed]` names, `isSeed: true`); running it again gives the same result. Every account uses `SEED_DEFAULT_PASSWORD` from `server/.env` (emails are case-insensitive). In development builds the login page lists these accounts under "Demo accounts"; it never shows the password.

| Role | Email | What it shows |
|---|---|---|
| Admin | `admin@seed.blanketrun` | Verification, allocation, trust & safety |
| Donor | `donor1@seed.blanketrun` | **Ayush Gusain** (sample reference donor): 2 certificates, a live 6-digit hand-over code, a pending offer, and a pickup that failed 3 times (urgent decision) |
| Donors | `donor2@…`, `donor3@seed.blanketrun` | Clean donors (the smoke check uses donor2) |
| Volunteers | `volunteer1@…` … `volunteer4@seed.blanketrun` (3 is offline) | volunteer1 has an NGO pickup waiting for the donor's code |
| Shelters (Delhi) | `sheltera@…`, `shelterb@…`, `shelterc@…` (verified, the allocation worked example), `shelterd@seed.blanketrun` (unverified) | Warehouse allocation flow |
| NGOs (Dehradun) | `ngo.doon@…`, `ngo.rajpur@…`, `ngo.rispana@seed.blanketrun` (verified) | Direct offers: open jacket / sweater / caps requirements |

Dehradun NGOs have no open blanket requirement on purpose, so the Delhi allocation worked example (A=43, B=6, C=51) stays exact.

### Failed pickups (3 unsuccessful attempts)

The NGO or its assigned volunteer reports each unsuccessful pickup (`POST /api/offers/:id/pickup-failed`). The offer goes back to the NGO to reschedule; on the 3rd failure it becomes **Pickup delayed · action required** and the donor chooses: **Change NGO** (the same items go as a new offer to another nearby verified NGO that needs them, which must accept), **Give one last chance** (once per offer; another failure comes straight back), or **Cancel** (the reservation is released). Nothing is ever reassigned automatically, and every report and decision is kept in the offer's activity log (who, role, reason, time).

## Testing

```bash
cd server && npm test
```

The suite has 158 tests covering:
- Registration, login, password hashing (bcrypt cost 10)
- JWT validation: missing, tampered, expired, wrong secret, deleted user, role read from the DB
- RBAC on every protected route, pagination and validation
- Model invariants: non-negative inventory, append-only ledger, one active need per shelter and category, secrets never serialized
- Transaction rollback, and two concurrent transactions on the same stock (exactly one commits, the other gets 409)
- Donation verify: partial acceptance, stock + ledger in one transaction, double verify → 409, events after commit
- Inventory adjust, shelter create/verify and visibility rules, need create/update/cancel and one-active-need rule
- Hinglish need parser: categories, numbers, urgency phrases, unparsed text
- Allocation engine: the docs/allocation.md worked example (A=43, B=6, C=51), caps, pending bundles, weather thresholds, 500 random invariant cases
- Weather: off mode, 3-day minimum, 1-hour cache, API failure never blocks
- Bundles: role-based visibility, 6 volunteers claiming one bundle at once (exactly one wins), assign/unassign, cancel (stock released, attribution removed)
- QR pickup: tampered, wrong secret, expired, wrong purpose, guessed nonce, wrong volunteer, reuse after pickup, 4 simultaneous scans; every attempt logged
- OTP delivery: stable code, 5 wrong tries lock it, expiry, wrong volunteer; success distributes stock, fulfils the need, updates shelter stock, donor timeline and notifications in one go
- Notifications: own only, unread count, mark one / all read
- Allocation runs: edit limits, approve (stock reserved, bundles, FIFO donor attribution), stale detection, 5 concurrent approvals (exactly one wins), two drafts racing for the same stock
- Seed consistency: ledger sums equal inventory, history bundles fully attributed, the worked example still holds
- Analytics: admin-only routes, overview/demand/trend numbers checked against the seed, public impact has no personal data
- Live tracking: off by default, start/stop, strict updates (no posting for another volunteer), donor/shelter/volunteer/admin visibility, unrelated users see nothing, confirm/cancel/unassign end visibility, stale shown as stale, delivery works without sharing, SSE snapshots
- Direct offers to NGOs: profile/availability/admin reject, radius and city discovery (verified only, matching ranks first), offer rules (availability, open requirement, condition, deadline, drop-off, consent, one open offer, photo bytes), privacy before/after acceptance, accept reserves and feeds allocation, reject/cancel reasons, concurrent accepts, needs saved before the feature
- Direct-offer hand-over: slot rules, volunteer and staff collectors, donor code (wrong tries, lock, reissue, two submissions at once), address hidden again after collection, confirm fewer with a note, requirement and shelter stock updated, public certificate with initials only, missed window → donor decision, one extension, expiry releases the reservation, chat permissions
- Trust (G3): one review per completed offer and one reply, hidden reviews leave the rating, one open problem report, admin correction updates offer/need/stock/certificate together, NGO-reported distributions take stock atomically, document type checks and limits, insights numbers
- Failed pickups: the NGO cannot cancel while the donor decides; volunteer/NGO reports, 3rd failure needs the donor, extension refused, nearest verified alternatives only, one last chance then straight back, change NGO opens a new pending offer and releases the old reservation, cancel, full audit trail
- NGO pickups: volunteer must accept before the address, code or collection; decline needs a reason and a note and returns the offer to the NGO; live tracking on accepted pickups
- Distribution email: only after receipt, once per offer, full donor name, NGO photo or a default from `images/`, no email when SendGrid is not set up, failure then retry (SendGrid mocked, never called for real in tests)
- GiveLoop seed: reservations equal accepted offers, demo states present, re-seeding is idempotent, public certificate + QR
- End to end: one API journey from registration through donation, need, allocation, claim, QR pickup, OTP delivery, donor timeline and public impact

## Demo

1. Open http://localhost:5173 and register as a Donor, Shelter or Volunteer, or log in with a seed account.
2. Each role lands on its own dashboard with its own sidebar. Wrong-role URLs redirect to your own dashboard.
3. Volunteer: toggle availability (saved to the database).
4. Admin: **Users** lists every account with role filter and pagination.
5. Everyone: **My profile** updates name and phone.
6. Donor: **Donate** → submit items → **My donations** → open the timeline.
7. Admin: **Donations** → Verify (accept fewer if some are unusable) → **Inventory** shows the new stock and ledger rows.
8. Shelter: **Shelter profile** (pick location on the map) → **Needs** → type "humein 40 kambal chahiye urgent, 15 sweater bhi" → Read my message → Save.
9. Admin: **Shelters** → Verify a new shelter. **Needs** lists active needs across shelters.
10. Admin: **Allocation** → Blankets → see the live ranking with reasons → **Generate draft** → edit a quantity → Save → **Approve & reserve**. Inventory now shows the stock as reserved and three bundles with codes are created.
11. Volunteer (`volunteer1`): **Open tasks** → Claim. Admin: **Bundles** → QR → Copy text (or show the QR). Volunteer: **Scan pickup** → camera or paste → Verify.
12. Shelter: **Incoming bundles** → "Volunteer is here: show delivery code". Volunteer: **Confirm delivery** → enter the 6 digits.
13. Donor: the bell shows "Your donation was delivered"; the donation timeline shows every step and where the items went. Admin: **Map** shows need and what is on the way.

14. Admin: **Overview** shows live stat cards and charts (deliveries per day, stock by category, demand per shelter); each chart has **Show as table**. Public: **Home** and **Transparency** show live impact totals.
15. Volunteer with a claimed task: **Dashboard** → **Start sharing location** (the browser asks for permission). The shelter's and the donor's dashboards show the volunteer live on a map; **Admin → Map** shows all live volunteers. **Stop sharing** or a confirmed delivery removes it everywhere.

16. Donor: **Find NGOs** → Near me (browser location) or By city → open an NGO → **Offer items** (photos, pickup area/address with consent, or drop-off) → **My offers**. Shelter: **Donation offers** → see area only → **Accept** (reserves the quantity; exact address appears) or **Decline** with a reason. Shelter: **Needs** → Edit → "Direct offers from donors" settings; **Shelter profile** → availability and organisation details. Admin: **Shelters** → Verify or Decline with a reason.
17. After accepting: Shelter **Donation offers → In progress** → **Schedule pickup** (pick the donor's time) → **Assign collector** (volunteer or own staff). Volunteer **NGO pickups** → **Accept** (or **Decline** with a reason and a note to the NGO). Once accepted, the donor's **My offers** shows a 6-digit hand-over code and the volunteer can share live location → **Enter donor's code**. Shelter **Confirm received** (fewer needs a reason). Donor gets a certificate; anyone can check it at **/certificates**. Both sides can use **Messages**; either can extend the window once.
18. Trust: donor **My offers → Rate this NGO** or **Report a problem**; NGO **Reply to review**. Shelter **Distributions** (records hand-outs, marked NGO-reported), **Insights**, and **Shelter profile → Documents**. Admin **Shelters → Docs** (accept/reject) and **Insights**; **Trust & safety** to resolve reports (optionally correct the received quantity) and hide reviews.
19. The wow moment: Shelter **Donation offers → Completed** → **Mark distributed** → add a photo (optional) and a note → tick the box → Confirm. The donor's inbox (or `EMAIL_TEST_RECIPIENT` in development) gets "Thank you for your donation, {name}!" with the photo. The offer card shows the email status, and the donor's **My offers** shows the photo.

The timed 3-minute judging script is in [docs/demo.md](docs/demo.md).

The seed also creates 9 completed deliveries spread over the last 4 weeks (with matching ledger rows), so the charts have real history. Analytics groups days in `ANALYTICS_TZ` (default `Asia/Kolkata`).

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: repo, models, auth, RBAC, UI shell, docs | ✅ |
| 2 | Supply: shelters, donations, inventory + ledger, needs + Hinglish parser | ✅ |
| 3 | Allocation engine, weather boost, transactional approval, double-approval tests | ✅ |
| 4 | Bundles, QR pickup, OTP handshake, notifications, donor timeline, map | ✅ |
| 5 | Analytics, public impact, polish, end-to-end test, demo script | ✅ |
| 6 | Live volunteer tracking with role-based visibility (SSE, polling fallback) | ✅ |
| G1 | Direct offers to NGOs: NGO profile and availability, discovery by radius/city, offers with photos, accept/decline/cancel, reservation against requirements | ✅ |
| G2 | Collection window + one extension, pickup slot, messages, collector, donor OTP, NGO quantity confirmation, certificate | ✅ |
| G3 | Reviews, NGO-reported distribution records, NGO analytics, admin documents and disputes | ✅ |
| G4 | Volunteer accept/decline for NGO pickups, live location on NGO pickups, any search radius, "Mark distributed" with the donor's photo thank-you email | ✅ |

## Known limitations

- Phone cameras can only scan QR codes over HTTPS or on localhost. On a plain-HTTP LAN address, use the "paste code" box on the scan page (admin copies the code text from the QR dialog).
- Notifications are in-app (bell, polled every 15 s). The one email is the donor's thank-you after distribution (SendGrid free tier). No SMS.
- Single collection centre.
- Direct-offer windows are checked every `OFFER_SWEEP_SECONDS` by an in-process timer (one API instance assumed). Chat refreshes every 10 s (no push).
- Live tracking draws straight lines, not road routes (no free keyless routing API is reliable enough). Volunteers get an OpenStreetMap directions link instead.
- Browsers only give GPS on HTTPS or localhost, the same as the camera. The stream hub is in-process, so it assumes one API instance.

## Future scope (not in the MVP)

- AWS deployment (planned separately; the code is cloud-agnostic and fully env-configured)
- LLM-based need parser (the rule-based parser sits behind a swappable `parseNeedMessage` interface)
- Route optimisation and road routing for volunteers
- SMS and more email notifications (beyond the distribution thank-you)
- Multiple collection centres
