# Jeevsetu — Emergency Response & Rescue Platform

Full-stack coastal & civic disaster response web application integrating three connected portals on a unified Node.js + Express backend and React + Vite frontend:

- **`/` — Citizen Emergency Portal:** Live crisis map, shelter capacity discovery, hazard reporting, hazard-aware Dijkstra + street-accurate safe routing, and Emergency SOS dispatch.
- **`/admin` — Administrator Control Room:** First-run setup / sign-in, live operational KPIs, crisis map, hazard verification queue, shelter & supply management, SOS assignment, rescue team provisioning, and emergency helpline directory.
- **`/rescue` — Rescue Officer Portal:** Officer-authenticated field dispatch portal with strictly scoped SOS assignments, hybrid safe route navigation, live GPS sharing, offline IndexedDB action queueing & auto-sync, and rescue status updates (`Accept`, `Start Rescue`, `Report Route Unsafe`, `Report Inaccessible`, `Mark Rescued`).

## Prerequisites

- **Node.js** 22+ (tested on Node.js 26)
- **npm** 10+

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env` to pre-configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, or `PORT`.
3. Start in development mode:
   ```bash
   npm run dev
   ```
4. Or build and run in production mode:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```
5. Open `http://localhost:3000`.

## First-Time Workflow Across Portals

1. Open `http://localhost:3000/admin` and create your Administrator account (if `ADMIN_EMAIL` / `ADMIN_PASSWORD` were not set in `.env`).
2. In **Rescue Team Management**, add a Rescue Officer (or click **Reset PW** on an existing officer) to issue a temporary password.
3. In **SOS Requests**, assign an active SOS request to that officer.
4. Open `http://localhost:3000/rescue` and sign in with the officer's email and password.

## Verification Scripts

- TypeScript check: `npm run lint`
- Unit tests: `npm test`
- Production build: `npm run build`
