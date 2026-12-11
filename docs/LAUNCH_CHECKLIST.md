# Final launch checklist

## Code and repo
- [ ] Create a **public** GitHub repository and push this folder (`git init && git add . && git commit -m "CareFlow" && git remote add origin <url> && git push -u origin main`)
- [ ] Confirm no secrets are committed (`.env` is git-ignored; none are used)
- [ ] README renders with screenshots; add your team name/members if the form needs them
- [ ] `npm install && npm test && npm run build` passes on a fresh clone

## Working demo (pick one host)
- [ ] Deploy `dist/` to Vercel, Netlify, Cloudflare Pages or GitHub Pages (build command `npm run build`, output `dist`). Hash routing means no rewrite rules are needed
- [ ] Open the live link on a phone and a laptop; load it once online so the offline cache is ready
- [ ] Demo tools > Reset demo data
- [ ] Try the full story once on the live link, including Simulate offline

## Video (max 2:00)
- [ ] Record following `docs/DEMO_SCRIPT.md`; trim to under 2:00
- [ ] Post on X with `#zurahack` and `@zura_hack` (`docs/X_POST.md`); add demo and repo links
- [ ] Copy the X post link into the submission

## Submission form
- [ ] Repository link, demo link, X video link
- [ ] Paste `docs/WRITEUP.md`
- [ ] Technologies and AI tools used: copy from README (AI usage disclosure and credits)
- [ ] Re-open every link while logged out

## Day of judging
- [ ] Reset demo data right before; keep the `#/clinic` and `#/simulator` tabs open
- [ ] Know the answers in `docs/JUDGE_QA.md`
