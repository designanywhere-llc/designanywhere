# Design Anywhere

Marketing site for [Design Anywhere](https://designanywhere.org) — a remote mechanical engineering team.

**Intended host:** GitHub Pages (this repo). **Replit is legacy** and should not receive new deploys.

| Environment | URL |
| --- | --- |
| **Custom domain (canonical)** | `https://designanywhere.org` |
| Pages preview | `https://designanywhere-llc.github.io/designanywhere/` |

Pages is published from the Vite client build (`dist/public`) by `.github/workflows/pages.yml`. The deploy artifact includes a root `CNAME` (`designanywhere.org`). The workflow builds with `BASE_PATH` from `actions/configure-pages` (`/` on a custom domain so assets load at the apex).

## Service card photos and motion

The homepage hero loops the logo sting under the headline. The Our Services intro loops the process clip. Product Design, 3D Modeling & CAD, and Machine & Tooling play their clip first, then cycle that card's real-work photos.

Drop real job photos into:

`client/public/images/services/<service-id>/02.jpg` … `04.jpg`

`01.jpg` stock leads are not in the rotation. See [`client/public/images/services/README.md`](client/public/images/services/README.md).

## Contact form

The `/contact` form POSTs JSON to the lead API:

`https://api.designanywhere.org/api/lead`

That URL is the `CONTACT_ENDPOINT` constant in `client/src/lib/submitContact.ts`. The static site stays on GitHub Pages. The API is a separate Vercel project (see [Lead API](#lead-api)).

The function writes the lead to Vercel Blob first, then emails it with Resend:

| Field | Value |
| --- | --- |
| **To** | `engineering@designanywhere.org` |
| **Bcc** | `jordanbell@designanywhere.org` |
| **From** | `Design Anywhere <leads@contact.designanywhere.org>` |
| **Reply-To** | the visitor's email |

If that POST fails — non-OK status, non-JSON body, `success` not `true`, a network error, or no response within about 10 seconds — the page opens the visitor's email app with a prefilled message to `engineering@designanywhere.org` (CC `jordanbell@designanywhere.org`) using their name, email, phone, service, subject, and message. Mailto has no Bcc field, so the fallback still uses CC. The form stays on screen with a link to open that email again and a plain display of the address. Very long messages are shortened so the mailto link stays usable.

`{ success: true, id, emailed: true, emailId }` counts as received. `{ success: true, id, emailed: false }` also counts as received: the lead was stored but Resend failed. A JSON `message` that mentions activation is still treated as received so an old FormSubmit confirmation body is not shown as a failure.

The JSON body includes the form fields, `type: "contact"`, a hidden `_honey` honeypot, and `_url`. `_cc` and `_captcha` are not sent. If `_honey` is non-empty, the API returns success and does not store or email the submission.

The Express `POST /api/contact` + Resend path is still in the repo for local/legacy use. The static site does not call it.

## Project estimator

The pricing page (`/pricing`) turns a plain-language project description into a ballpark by service and hours. It runs in the browser. There is no API key and no language-model call.

Phrase lists, hour ranges, and the complexity adjustments (part count, size, production, metal, PDM setup, “CAD only”) live in [`client/src/lib/projectEstimateRules.ts`](client/src/lib/projectEstimateRules.ts). That file explains how a match becomes hours. Dollar rates stay in `ESTIMATE_SERVICES` inside [`client/src/lib/estimate.ts`](client/src/lib/estimate.ts) — the estimator reads them from there.

After you change a phrase or an hour range:

```bash
npm run test:quote
```

The samples in `client/src/lib/projectEstimate.test.ts` are the descriptions and ranges the page is checked against. A description that matches nothing gets a small consultation package, and the page says the first conversation is free and the final quote comes after that.

**Schedule your project** uses the same lead API as the contact form. A quote sends `type: "quote"` and an `estimate` object (`description`, `services` with each service’s hours, rate, and cost, and `total`), plus `name` and `_honey`. The API stores that object on the lead and includes the breakdown in the email. The `message` is also a plain-text copy, so the mailto fallback stays readable if the POST fails.

## Lead API

Source: `services/lead-api`. It deploys on its own to `https://api.designanywhere.org` as `POST /api/lead` (plus an `OPTIONS` preflight). GitHub Pages does not build or upload it (`.github/workflows/pages.yml` ignores that directory).

Vercel project settings:

| Setting | Value |
| --- | --- |
| **Root Directory** | `services/lead-api` |
| **Framework Preset** | Other |
| **Build Command** | empty — this package has no build script. Do not use the repository `npm run build` or `npm run build:client`. |
| **Output Directory** | empty — no static output. Do not set `dist`, `dist/public`, or `public`. |

The repository-root `vercel.json` fails the build on purpose if the Root Directory is left as the repo root, so the marketing site cannot be published on the API host.

Create the Blob store as **private** and connect it to this Vercel project. Vercel then injects `BLOB_READ_WRITE_TOKEN`. Leads are stored at `leads/YYYY/MM/<ISO timestamp>-<random>.json`. If the store rejects private access, the function retries once as a public blob with an unguessable suffix and does not publish a listing. Success is returned only after the blob write. A sent email responds `{ success: true, id, emailed: true, emailId }` (`emailId` is the Resend message id). If email fails after the blob write, the response is `{ success: true, id, emailed: false }` and the failure is written back onto the blob (or a `.email-error.json` sidecar).

`POST /api/lead` reads a JSON object (`Content-Type: application/json`), which is what the contact form sends. An empty body, or any body that is not a JSON object, returns `400` `{ "success": false, "error": "Required: name, email, message" }`. A JSON object missing only some of those fields names the missing ones, for example `Required: email`. A field that is present but invalid still returns that field's own message, such as `Please enter a valid email address`.

List recent leads (for the owner's assistant):

```bash
BLOB_READ_WRITE_TOKEN=... npm run leads:list
npm run leads:list -- --limit 20
```

### Environment variables

Set these on the **Vercel** project. Do not commit secret values. GitHub Pages does not read them.

| Variable | Required | Notes |
| --- | --- | --- |
| `RESEND_API_KEY` | Yes, to send mail | From the Resend dashboard. `contact.designanywhere.org` is the verified sending domain. |
| `CONTACT_FROM_EMAIL` | No | Default `Design Anywhere <leads@contact.designanywhere.org>`. |
| `CONTACT_TO_EMAIL` | No | Default `engineering@designanywhere.org`. |
| `CONTACT_BCC_EMAIL` | No | Default `jordanbell@designanywhere.org`. |
| `CONTACT_ALLOWED_ORIGIN` | No | Comma-separated. Default `https://designanywhere.org,https://www.designanywhere.org`. |
| `BLOB_READ_WRITE_TOKEN` | Injected | Set automatically when a Blob store is connected to the project. |

`http://localhost:5173` is also allowed when `NODE_ENV` is not `production`. When `CONTACT_ALLOWED_ORIGIN` is set, it replaces the default list (localhost in non-production is still added).

The legacy local Express server still reads `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_TO_EMAIL`, and `CONTACT_BCC_EMAIL` for `POST /api/contact`. Its From default remains the Resend sandbox sender.

## Scripts

```bash
npm install
npm run dev            # legacy: Vite + Express (Resend API still mounted)
npm run check          # tsc
npm test               # contact form submit, mailto fallback, and lead API
npm run leads:list     # list recent lead blobs (needs BLOB_READ_WRITE_TOKEN)
npm run build:client   # static marketing site → dist/public
npm run preview        # preview the Vite client build
npm run build          # full client + Express bundle (local / Replit leftover)
npm start              # production Express (dist/index.cjs)
```

## GitHub Pages

1. Repo **Settings → Pages → Source: GitHub Actions** (required once).
2. Push to `main` (or run **Deploy GitHub Pages** via workflow_dispatch).
3. Canonical: **https://designanywhere.org** (preview: **https://designanywhere-llc.github.io/designanywhere/**).

The workflow builds with `BASE_PATH` from `actions/configure-pages` so asset URLs work on the project site (`/designanywhere/`) and on the custom domain (`/`). `npm run build:client` prerenders `/`, `/contact/`, and `/pricing/` as their own HTML (unique title, description, canonical URL, and JSON-LD) plus `404.html`, `robots.txt`, and `sitemap.xml`. Canonical and sitemap URLs use `https://designanywhere.org`.

### Custom domain

A root `CNAME` file (`designanywhere.org`) is copied into `dist/public` after `build:client` so the Pages artifact publishes the apex domain. DNS is managed outside this repo (Squarespace); do not drop existing iCloud mail records.

| Host | Type | Value |
| --- | --- | --- |
| `@` (apex) | A | `185.199.108.153` |
| `@` (apex) | A | `185.199.109.153` |
| `@` (apex) | A | `185.199.110.153` |
| `@` (apex) | A | `185.199.111.153` |
| `www` (optional) | CNAME | `designanywhere-llc.github.io` |

Leave MX and TXT records for iCloud mail unchanged. After DNS points at GitHub, wait for Pages HTTPS on `designanywhere.org`.

## Required secrets

**None for GitHub Pages.** The contact form in the browser calls the public lead API; it does not embed keys.

The Vercel lead API needs the variables in [Lead API](#lead-api). Copy `.env.example` for local names. Never commit `.env`.
