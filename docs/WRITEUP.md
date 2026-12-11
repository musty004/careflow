# CareFlow: project write-up

**Tagline:** Less waiting. Better care.
**Track fit:** Social impact (with a small, safe assistant for the AI and agents track).

## The problem
Patients in many community clinics queue from the early morning and still may not be seen. They cannot tell when to arrive, many have only a basic phone and no data plan, and clinic systems that rely on constant internet stop working when connectivity fails. Long, opaque waits mean lost workdays, crowded waiting rooms and people leaving unseen.

## What we built
CareFlow is a working, offline-first queue system for low-resource clinics:
- **Patients** join from a web form or a basic-phone text-menu flow and receive a ticket, position, an estimated wait and a suggested arrival time.
- **Staff** use one simple dashboard: call next, start, complete, skip, mark absent, add walk-ins, and change priority with a required reason and a full audit trail.
- **Transparent priority** ("staff-assisted priority guidance") orders the queue by clear rules with a fairness step so standard visits are not stuck forever. Staff can always override. It is not a diagnosis tool.
- **Offline-first**: every change is saved on the device first, then synced automatically. Two devices that both worked offline converge to the same queue, and conflicts are reported, not hidden.
- **Analytics** for managers: served today, average wait, peak hour, completed vs waiting, service mix, queue over time.
- **Honest simulator** for SMS/USSD so judges can try the basic-phone experience without any paid provider.

## Why it can work
The design starts from constraints, not features: unreliable internet, shared or basic phones, non-technical staff, and no room for clinical risk. The prototype keeps data minimal (a first name or nickname and a phone number), makes every automated decision overridable, and labels every estimate as an estimate.

## How it works technically
React + Vite front end, IndexedDB for on-device storage, an append-only **operation log** whose pure reducer builds queue state, a cloud adapter interface (in-browser demo cloud by default, FastAPI + SQLite optionally), and a PWA service worker for offline loading. 35 unit tests, 3 API tests, 64 browser checks and an axe-core scan run against the finished build, including a two-device test with a real network outage.

## Technologies and AI tools used
React, Vite, React Router, vite-plugin-pwa/Workbox, IndexedDB, FastAPI, SQLite, Vitest, pytest, Playwright, axe-core, Fontsource fonts (see README for full credits). **AI tools:** Claude (Anthropic) generated and iterated the code, design, tests and documents as an autonomous coding agent under the team's direction. The in-app "Operations assistant" is rule-based, uses only local data and calls no AI service.

## Impact: goals, not claims
We have **not** measured results in a live clinic and make no statistics claims. The goals this design targets: reduce unnecessary time spent waiting, reduce overcrowding, improve clinic visibility, support patients without smartphones, and improve staff coordination.

## What is next
A one-clinic pilot to measure real waiting time; a real SMS/USSD adapter via an aggregator; staff accounts and roles; estimates learned from each clinic's history; local-language and voice prompts.

## Safety and privacy
Not a medical record. No diagnosis, medication or ID data. Urgent-care notice on the join form. Staff review every self-reported urgent flag. Demo data is fictional.
