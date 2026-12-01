# StrengthLog

Personal training companion for the **Beast Powerlifting Program**. One user, passcode-locked, installable on iPhone as a full-screen app, free to run.

Live: https://strengthlog-one.vercel.app

## What it does

- **Today** opens on today's split (Mon Push · Tue Pull · Wed Legs · Thu Rest · Fri Upper · Sat Lower · Sun Rest) with sets, reps and rest built in. The week strip previews other days.
- **Offline-first**: every entry is saved on the phone first, then synced to the database when there is a connection. Settings → Your data shows sync status and saves or restores a backup file.
- **Logging**: tap a lift → animated demo, set chips, big weight/reps steppers (hold to accelerate), plates-per-side for barbell lifts, rest timer with chime.
- **Progression**: top set +2.5 kg (upper, 5 kg on a barbell) / +5 kg (lower) after hitting the top of the rep range 2 sessions running; back-offs ~12.5% lighter; every 6th week deloads (−20%, one set fewer).
- **Body**: one-tap weigh-in, 7-day average trend, flag when gaining >1%/week for 3 weeks.
- **Abs**: shown under every day; tap a move for a 3-2-1 start, timed or reps set and a fixed 40 s rest. Sets per move are saved on “Circuit done” and shown next time. A → B → C rotation.
- **Streak**: years / months / days since 11 Jul 2026; +1 for each day with every set and the abs done.
- **History**: PR board (squat, bench, deadlift, weighted pull-up) with e1RM trend, past sessions.
- **Offline**: service worker caches every screen; data lives in IndexedDB and unsent writes stay queued until the server confirms them.

The program content lives in `src/lib/program-data.ts` (transcribed from the program doc). Exercise animations are a small 2D rig in `src/lib/figure/`.

## Stack

Next.js 16 (App Router) · Drizzle ORM · Neon Postgres (free plan) · Vercel Hobby · GSAP · React Bits (Counter, ClickSpark).

## Local dev

```bash
cp .env.example .env.local   # point DATABASE_URL at a local Postgres
npm install
npm run db:setup             # migrate + seed
npm run dev
```

## Production

Neon was added through the Vercel Marketplace (free plan), which sets `DATABASE_URL` / `DATABASE_URL_UNPOOLED`. `APP_PASSCODE` (digits) and `AUTH_SECRET` are Vercel env vars.

Deploys are automatic: every push to `main` on GitHub (hassanlmezher/gym-app) builds and goes live on Vercel. Pushes to other branches get preview URLs.

After a schema change: `npm run db:generate`, then run `npm run db:migrate` with the production `DATABASE_URL_UNPOOLED` exported, then push.

Change the passcode: `vercel env rm APP_PASSCODE production`, `vercel env add APP_PASSCODE production`, redeploy. Changing it signs the phone out.

## Install on iPhone

Safari → open the live URL → Share → **Add to Home Screen** → Add. Launch from the icon (full-screen, works offline), enter the passcode once.
