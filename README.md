# CareFlow

**Less waiting. Better care.** 

CareFlow is a clinic queue that works for people with basic phones and for clinics with unreliable internet. Patients join a queue, get a ticket and an estimated wait, and come in when their turn is near instead of sitting in the waiting room all day. Staff manage everyone from one simple screen, and it keeps working when the connection drops.

Built for **Zura Hack: Beta Edition** by Muhammad Mustapha.

![CareFlow home page](docs/screenshots/landing.png)

> This is a prototype with made-up demo data. It manages a queue. It does not diagnose anyone and it is not a medical record. Clinic staff make every clinical decision.

## Why I built this

In a lot of community clinics, people arrive at dawn and wait most of the day because nobody can tell them when they will be seen. Many of them don't have a smartphone or data, so a typical app doesn't help. And when the clinic's internet goes down, most software stops working.

I wanted something that starts from those limits: basic phones, bad connections, busy staff.

## What it does

**For patients**
- Join a queue on the web, or with a simple text menu on a basic phone
- Get a ticket number, your place in line, an estimated wait and a suggested time to arrive
- Check your status again at any time, or find your ticket with your phone number

**For clinic staff**
- See everyone waiting in one list (it switches to cards on a phone)
- Call the next patient with one button
- Start, complete or skip a visit, or mark someone absent
- Add walk-in patients at the front desk
- Change a patient's priority, with a reason, which is saved in a history log
- Keep working offline. Changes are saved on the device and sync when the internet comes back

**For clinic managers**
- Patients served today, average wait, the busiest hour, and the queue over the day

## How the queue is ordered

The order is fixed and shown in the app so everyone can see it is fair:

1. Urgent concern
2. Pregnant patient
3. Child
4. Elderly patient
5. Person with disability
6. Standard

Inside each group it is first come, first served. If someone has waited more than 60 minutes, they move up one group, so standard patients are never stuck forever. Staff can always change the order, and anyone who marks themselves "urgent" is flagged for staff to check.

The wait estimate is simple on purpose: **people ahead × average visit time ÷ staff on duty.** It is always labelled as an estimate.

## Screenshots

| Clinic dashboard | Joining a queue |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Join form](docs/screenshots/join.png) |

| SMS/USSD simulator | Analytics |
|---|---|
| ![Simulator](docs/screenshots/sim.png) | ![Analytics](docs/screenshots/analytics.png) |

## Try it

You need [Node.js](https://nodejs.org) (the LTS version).

```bash
npm install
npm run dev
```

Then open http://localhost:5173. No accounts, keys or paid services are needed. Demo clinics load automatically.

**Quick demo**
1. Click **Demo tools** (top right) and choose **Reset demo data**.
2. Open the **SMS/USSD demo**, dial, and join a queue the way a basic-phone user would.
3. Open the **Clinic dashboard** and you'll see that patient. Call the next patient.
4. In **Demo tools**, turn on **Simulate offline**. Keep working: add a walk-in and call someone.
5. Turn it back off and watch **All changes synced**.

The SMS/USSD part is a clearly labelled simulator. No real text messages are sent. Connecting a real SMS provider is on the roadmap.

## How offline mode works

Every action (joining, calling, completing, changing priority) is saved on the device first, in the browser's built-in database. If there's no connection, the app shows **Offline** and marks those changes **Awaiting sync**. Refreshing the page doesn't lose them.

When the connection comes back, the app sends its saved changes and fetches what other devices did. If two devices changed the same patient (for example both called them), the second change isn't applied and the activity feed says so. Nothing is silently lost.

There's an optional Python server (`server/`) for syncing separate devices, like a phone and a laptop:

```bash
pip install -r server/requirements.txt
npm run api
```

Then open the app with `?api=http://YOUR-COMPUTER-IP:8000` at the end of the address.

## Privacy

CareFlow only keeps a first name or nickname, a phone number, and the clinic and service. Staff see only the last 4 digits of the phone number. No diagnoses, medicines, ID numbers or bank details are stored.

## Built with

- React and Vite
- React Router
- IndexedDB (storage on the device)
- vite-plugin-pwa (so the app loads offline after the first visit)
- FastAPI and SQLite (optional sync server)
- Vitest, pytest, Playwright and axe-core (testing)
- Fonts: Schibsted Grotesk, Atkinson Hyperlegible and Big Shoulders Display, via Fontsource (SIL Open Font License)

All icons and illustrations are original.

## AI tools used

I used **Claude (by Anthropic)** as a coding assistant to help write the code, tests and documentation, while I directed the product, design decisions and testing.

The "Operations assistant" inside the app is **not** an AI model. It is a small set of rules that answers questions like "How many patients are waiting?" from the clinic's own data, shows how it worked out each answer, and refuses medical questions.

## Testing

```bash
npm test              # 35 tests: queue rules, offline sync, text menu, assistant
npm run test:api      # 3 tests for the Python server
```

## Limitations

- It hasn't been tried in a real clinic yet, so I don't claim any measured results.
- The SMS/USSD flow is a simulator. Real USSD needs a short code from a mobile network.
- There are no staff logins yet.
- Without the Python server, syncing only works between tabs in the same browser.
- The app needs one online visit before it can open offline.

## What's next

- Pilot it with one clinic and measure real waiting times
- Connect a real SMS provider
- Staff accounts and roles
- Wait estimates that learn from each clinic's own history
- Local languages and voice prompts
