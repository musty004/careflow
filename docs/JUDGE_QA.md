# Likely judge questions and strong answers

**Is the SMS/USSD real?** No, and the app says so. It is a "Demo SMS/USSD Simulator" that runs the exact menu logic a real adapter would call. Real USSD needs an operator short code; an aggregator adapter is the next step. We chose honesty over a fake claim.

**Does the offline mode actually work, or is it a label?** It is real. Each change is written to IndexedDB before the UI updates, survives a refresh, and is pushed when connectivity returns. We test it with the browser's true offline mode, with two separate devices through the Python server, and with unit tests where two devices both work offline and converge to identical state.

**What if two staff change the same patient while offline?** Operations are merged in time order. An update that no longer makes sense (for example calling someone already completed) is not applied, and the activity feed and a toast say so. Nothing is silently lost.

**Is the priority ordering safe? Is this medical triage?** No. It is "staff-assisted priority guidance" for ordering a queue. Staff confirm or change any flag, every change needs a reason, and it is logged. A patient's own "urgent" choice is flagged "Needs review". The join form tells people in an emergency to tell staff or call emergency services. We never diagnose.

**Is it fair to standard patients?** The fairness step moves anyone who has waited 60 minutes up one group (never into urgent). Rules are shown on the dashboard and Help page and live in one config file.

**How accurate is the wait estimate?** It is a simple, deliberately explainable formula: patients ahead x average visit time / staff on duty. It is always labelled an estimate. Learning from each clinic's history is on the roadmap.

**What data do you collect?** A first name or nickname and a phone number, plus clinic, service and priority group. Staff see only the last 4 digits. No diagnoses, medicines, ID or bank data.

**Where is the AI?** In the building (Claude wrote the code, design and tests) and in a small rule-based assistant that answers queue questions from local data, shows its calculation, refuses medical questions and says when it does not know. We deliberately did not add a medical chatbot.

**What did you measure about impact?** Nothing yet, and we say so. We state goals (less waiting, less crowding, better visibility) and propose a one-clinic pilot to measure waiting time properly.

**Why not just a ticket-number app?** Because the hard parts are the constraints: basic phones, outages, and trust. Offline sync, text-menu access, transparent rules and staff override are the product.

**Could this scale?** The sync contract is four methods over an append-only log, so the server can move to a hosted database. Auth, roles and rate limits are the first additions.

**What would you build next?** Pilot clinic, real SMS adapter, staff accounts, learned estimates, local languages and voice.

**How reliable is the demo?** It needs no network, keys or accounts. One click resets the data. The build passes 35 unit tests, 64 browser checks, an accessibility scan and a two-device sync test.
