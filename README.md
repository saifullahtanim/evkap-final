# ⚡ EVkap

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit_App-00C853?style=for-the-badge&logo=vercel&logoColor=white)](https://evkap-91g9.vercel.app/)
[![Node.js](https://img.shields.io/badge/Node.js-20.9%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Supabase](https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

**EVkap** is a zone-based electric vehicle (EV) ride-booking Progressive Web App (PWA) designed specifically for residential communities and university campuses across Bangladesh. This repository contains the interactive operational dashboard and the Supabase backend foundation.

🌐 **Live Deployment:** [https://evkapdemo.vercel.app/](https://evkapdemo.vercel.app/)

---

## ✨ Key Highlights

- **Zone-Based Fleet Dispatch:** Drivers register their own vehicle and choose a duty area; requests prioritize eligible drivers in the pickup area, then fall back to the nearest eligible driver elsewhere.
- **PWA Ready:** Installable, mobile-first experience for riders and operators.
- **Supabase Foundation:** Structured for real-time telemetry, authentication, and persistent trip logging.

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** `v20.9` or newer
- **npm** (comes bundled with Node.js)

### Local Setup
Open your terminal (or PowerShell) in the repository root and run:

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev
```

### Authentication setup

1. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and either `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from **Supabase Dashboard → Project Settings → API**. Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` from Google Cloud with Maps JavaScript API enabled; restrict the browser key to your app's HTTP referrers and add it to each Vercel environment. Restart the Next.js dev server after changing the file.
2. Apply the migrations in `supabase/migrations` to your Supabase project. Local Supabase email confirmation is enabled and uses the code-only template in `supabase/config.jsonc` and `supabase/templates/confirmation.html`; local confirmation messages are available in Supabase Inbucket at `http://localhost:54324`. Restart the local Supabase stack after changing its config.
3. In **Supabase Dashboard → Authentication → URL Configuration**, set the site URL and allow `http://localhost:3000/**` for local callbacks. Add your deployed app's callback URL pattern as well when deploying. Password recovery uses `/auth/callback?flow=recovery` and then opens `/auth/reset-password`.
4. To send a numeric email code rather than a confirmation link, keep email confirmations enabled and edit the **Confirm signup** email template in **Authentication → Email Templates** to display `{{ .Token }}` (not `{{ .ConfirmationURL }}`). Configure custom SMTP in **Authentication → SMTP Settings** for reliable delivery outside local development.
5. To enable the social buttons, create Google and Facebook OAuth apps, enable both providers in **Authentication → Providers**, set their client IDs/secrets, and add the Supabase callback URL shown by each provider in its OAuth app settings. The app callback allow-list from step 3 is separate and also required.

Passenger signup activates after email verification. Driver applications are visible to both their Community Admin and Super Admin, and either can approve them. Community Admin applications require an existing Super Admin's approval. Super Admin registration uses the public 6-digit educational setup code `451806`; entering it creates an active Super Admin account immediately and the code can be reused. This demo setting is intentionally public and should be removed or replaced with an access-controlled bootstrap mechanism before production use.
