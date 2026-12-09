# Design Anywhere

Marketing site for [Design Anywhere](https://designanywhere.org), a remote mechanical engineering practice.

**Live site:** https://designanywhere.org

The site includes engineering services, a Custom Business Systems section, a contact form, and a browser-only project estimator that turns a plain-language description into a high-level ballpark by service and hours. Custom Business Systems is offered on the homepage today: sales pipeline and funnel tracking, revenue forecasting, project Gantt charts and capacity planning, people economics, multi-brand profit and loss, and S-corp payroll and quarterly tax prep worksheets (preparation only, not filing). Module toggles, role and group permissions, and lean ERP/MRP stay marked coming soon on that page. The estimator runs in the browser: it does not call a language model and does not embed API keys in the page. Contact and quote requests are sent to a separate lead API. The static site is published with GitHub Pages.

## Stack

- TypeScript, React, Vite, and Tailwind CSS
- GitHub Pages for the static marketing site

## Local development

Node.js is required.

```bash
npm install
npm run dev            # local development server
npm run check          # TypeScript check
npm test               # unit and smoke tests
npm run build:client   # build the static marketing site
npm run preview        # preview the client build
```

Copy `.env.example` for local environment variable names if you need them. Do not commit a filled `.env`.
