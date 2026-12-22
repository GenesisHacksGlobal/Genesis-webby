# genesishacks.com

Vite, React and TypeScript, hosted on Vercel. Every page is rendered to HTML at build time, then taken over in the browser. The forms and the certificate lookup are functions in `api/`.

```bash
npm install
npm run dev        # work on the site
npm run build      # import events, check types, build, render every page
npm run preview    # look at the build
```

## Where facts live

Change a fact in one place and every page follows.

| What | File |
|---|---|
| Delhi event, contact details, headline figures | `src/data/site.json`, read through `src/data/site.ts` |
| Event list | `data/*.xlsx`, then `npm run events` writes `src/data/events.json` |
| Hackers Occupied Pune | `src/data/pune.json` |
| Team roles and photos | `src/data/team.json` |
| Legal text, operator address, Grievance Officer, court city | `src/data/legal.json` |

## Certificate lookup key

The participant table still needs converting to the keyed format. Do it in this order; a converted table without its key answers no lookups.

1. Make a key: `openssl rand -base64 32`. Store it in a password manager. Never commit it.
2. In Vercel, add it as `CERT_LOOKUP_KEY` for Production and Preview.
3. Keep a private copy of `api/_data/hackers-occupied-pune.json` outside the repo. You need it to change the key later.
4. Convert the table and check it. `read` keeps the key out of your shell history:

   ```bash
   read -rs CERT_LOOKUP_KEY && export CERT_LOOKUP_KEY
   npm run certificates -- rekey api/_data/hackers-occupied-pune.json api/_data/hackers-occupied-pune.json
   npm run certificates -- check api/_data/hackers-occupied-pune.json
   ```

5. In `src/data/legal.json`, change the last sentence of "Certificate checks" to say the names are encrypted and the hashes are keyed.
6. Commit the converted table, deploy, and look up one certificate on the live site.

Never put raw participant data in this repo.

## Tests

```bash
npm run typecheck
npm run test:certificates
npm run test:forms
npm run test:browsers -- --project=chromium --project="Pixel 7"
```

`tests/README.md` explains the browser tests, including Firefox, Safari, iPhone and iPad, and how to run them against the live site.

## Gallery photos

Add the 1280 px WebP under `public/gallery/`, then run `python3 scripts/photo-variants.py` for the smaller copies phones download. The home page's ink drawings come from `python3 scripts/engrave.py --all`.

## Logos

Brand logos wait in `design/logos-pending-approval/` and are not published. Put one back only after the brand approves it in writing.
