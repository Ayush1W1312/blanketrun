# BlanketRun: 3-minute demo script

Everything shown is live. Each click calls the real API and every number comes from the database.

## Before you start (5 minutes before judging)

```bash
docker compose up -d                # MongoDB replica set
cd server && npm run seed           # fresh sample data, including 4 weeks of past deliveries
cd server && npm run dev            # API on :5000
cd client && npm run dev            # UI on :5173
```

Seed accounts all use the password in `SEED_DEFAULT_PASSWORD` (server/.env). `npm run seed` prints the list:
`admin@seed.blanketrun`, `donor1@seed.blanketrun`, `sheltera@seed.blanketrun` (Shelter A), `volunteer1@seed.blanketrun`, `volunteer2@seed.blanketrun`.

Open four browser windows (or one normal and three private windows), one per role: **Admin**, **Donor**, **Shelter A**, **Volunteer 1**. Keep a phone with a camera ready for the QR step (or use the paste fallback).

## Script

| Time | Who | Do | Say |
|---|---|---|---|
| 0:00 | Public | Open http://localhost:5173. Point at the **Live impact** strip. | "Winter donations pile up in one place while shelters run out. These numbers are live from the database: items delivered, shelters served, donors." |
| 0:15 | Donor | **Donate** → 30 Blankets, good condition → Submit. | "A donor pledges blankets." |
| 0:25 | Admin | **Donations** → Verify → accept 28 (2 unusable) → Confirm. Open **Inventory**: +28 and a `DONATION_IN` ledger row. | "The collection centre accepts what is usable. Every unit change is in an append-only ledger." |
| 0:45 | Shelter A | **Needs** → type `humein 25 sweater chahiye urgent, 20 topi aur dastane bhi` → **Read my message** (reads 25 Sweaters + 20 Caps & gloves, High) → Save. (Shelter A already has a blanket need from the seed, so don't post blankets here.) | "Shelters write the way they talk. A rule-based parser reads Hinglish. No AI guesswork; the shelter checks before saving." |
| 1:05 | Admin | **Allocation** → Blankets. Show the ranking and the reason text. **Generate draft** → **Approve & reserve**. | "Allocation is a fixed formula: severity, people, urgency, days since last delivery, plus a live weather boost from Open-Meteo. Every number is explained. Approve reserves stock and creates bundles in one transaction." |
| 1:35 | Volunteer 1 + 2 | Both open **Open tasks** and press **Claim** on the same bundle at the same time. | "Two volunteers grab the same task. Exactly one wins; the other gets 'already claimed'. That is an atomic update, tested with six at once." |
| 1:45 | Volunteer → Shelter | Volunteer **Dashboard** → **Start sharing location**. Shelter A dashboard: the volunteer appears LIVE on the map. | "Once a volunteer has the bundle, they can share their live location. Only this shelter and the donors whose items are in it can see it, and it switches off by itself after delivery." |
| 1:50 | Admin → Volunteer | Admin **Bundles** → **QR**. Volunteer **Scan pickup** → scan (or paste). Scan again → "already used". | "The QR is a signed token that expires. After pickup the nonce rotates, so a photo of the QR is useless." |
| 2:10 | Shelter A → Volunteer | Shelter **Incoming bundles** → "Volunteer is here: show delivery code". Volunteer **Confirm delivery** → type one wrong digit first ("4 attempts left"), then the right code. | "Delivery is a handshake. Only the shelter sees the code, five tries then it locks." |
| 2:30 | Donor | The bell shows "Your donation was delivered". Open the donation **timeline** → "Where it went". | "The donor sees exactly which shelter got their blankets." |
| 2:45 | Admin | **Overview**: stat cards, the 30-day deliveries trend, stock by category, demand per shelter. Press **Show as table** on one chart. | "Every number on this page is a live aggregate. Nothing is hardcoded." |
| 2:55 | Public | **Transparency** page. | "And the public sees the totals, without any personal data." |

## Extra minute: giving directly to an NGO (if judges ask)

1. Donor 1 → **Find NGOs** → **Near me** (allow location) → Shelter A → **View NGO**: verification scope, requirements with received / on the way / still needed. Say: "Only verified NGOs, and only what they actually still need."
2. **Offer items** on the blanket requirement → quantity 6, add a photo, area + address, tick the consent → **Send offer**.
3. Shelter A → **Donation offers**: only the area is visible → **Accept**. Now the exact address appears and 6 blankets are reserved. Say: "Allocation now counts these as on the way, so the warehouse won't send them twice."
4. Back up plan: **Decline** with a reason instead; the donor sees the reason.

## If something goes wrong

- **Camera will not open on the phone:** cameras need HTTPS or localhost. Use **Copy text** on the admin QR modal and paste it on the volunteer page.
- **No weather boost shown:** Open-Meteo is unreachable or `WEATHER_MODE=off`. Allocation still works; the page says the weather is off.
- **Approve says "stock changed":** another draft or delivery changed the numbers. Press **Generate draft** again.
- **Start over:** `cd server && npm run seed` resets everything.
