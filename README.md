# Campus

The Intelligent Campus Ecosystem: attendance, a live 3D digital twin, inventory, resource exchange and maintenance for one college. Only its students and staff can sign in; there are no public pages.

## Run it

Needs Node 20.9 or newer. No database to install: Campus runs an embedded PostgreSQL in `.data/` and fills it with a sample college on first start.

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:3000, and choose a role under **Demo mode**. For the faster production build, use `npm run build`, then `npm start`. Only one server can use `.data/` at a time.

| Command | What it does |
| --- | --- |
| `npm test` | Exchange engine, access rules and full workflows, on a throwaway database |
| `npm run typecheck` | TypeScript check |
| `npm run db:reset` | Deletes the embedded database (stop the server first) |

Both servers listen on this computer only, because demo accounts have no passwords. To try it on a phone, run `npx next start -H 0.0.0.0` on a network you trust. Phone browsers allow the camera and GPS only over HTTPS, so those need a real deployment or an HTTPS tunnel.

## Demo mode

On by default and labelled on every signed-in page. Location and face results are simulated and stored as `simulated`, never as verified. Teachers can open their classes at any time, and Sundays show Monday's timetable. An admin can reset the sample data in Settings.

## Going live

1. Copy `.env.example` to `.env.local`. Set `APP_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `DATABASE_URL`. `SEED_DEMO` controls whether sample data is added.
2. Start the app, sign in with that admin account, and set the attendance boundary under Campus layout.
3. Turn demo mode off in Settings. Demo accounts stop working.

In live mode the server checks the real distance and accuracy of the student's position. **No face verification provider is included**, so students ask their teacher to verify them in person. To add a provider, implement the interface in `src/server/identity.ts`; it must include liveness detection.

GPS can be spoofed and does not prove presence. Settings can also require the room code, which changes every 30 seconds.

### Vercel

Connect a hosted PostgreSQL that sets `DATABASE_URL` (Neon from the Vercel Marketplace does), and set `APP_SECRET`. Functions run in the region in `vercel.json`; keep it near the database.

While a Vercel site is in demo mode, anyone with the link can press a demo button. Demo accounts there cannot change accounts or settings or upload photos, and the database hides real people from them. Anyone can register, but a real administrator has to approve the account. To get that administrator, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the Vercel project, redeploy, and sign in. Turn demo mode off before real use.

Open pages refresh every 20 seconds on Vercel, rather than instantly.

### Supabase

Set `DATABASE_URL` to the project's Postgres connection string. Tables go into their own `campusiq` schema with row-level security. This has not been tested against a Supabase project. Campus uses Supabase as a database only: sign-in is its own, and maintenance photos are stored in Postgres, not Supabase Storage.

## Sessions

Only the teacher who takes a class can open its attendance session; the API and the database both refuse everyone else. To try both sides at once, sign in as the teacher in one browser and as a student in a private window.

## The reference college

The sample college follows Jai Bharath Arts and Science College. Facts shown on the Campus overview page are in `src/lib/college.ts` and come from jbasc.ac.in. People, rooms, stock and attendance are invented.

## Accounts and look

People request an account from the sign-in page, and an admin activates it under Users. Colours are set once, at the top of `src/app/globals.css`.

## How it fits together

- `db/` schema, constraints, indexes, row-level security
- `src/server/` API router, sign-in, attendance, transfers, insights
- `src/lib/exchange.ts` the recommendation engine, as pure functions
- `src/components/twin/` campus, floor plan and classroom views
- `src/app/(public)`, `src/app/(app)` pages

Every API call runs as the signed-in person inside a transaction, so the database enforces who can see what as well as the API. Database changes are pushed to open pages through `/api/events` (on Vercel, pages refresh on a timer).
