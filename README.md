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

### Central authentication portal

Production login and signup links use `https://accounts.evkap.live`. The existing Supabase browser/server clients are reused, and production auth cookies are scoped to `.evkap.live` so sessions can be read by the role workspaces. Users will need to sign in once after this cookie-scope change is deployed.

In Supabase Dashboard, open **Authentication → URL Configuration**:

- Set **Site URL** to `https://accounts.evkap.live`.
- Add `https://accounts.evkap.live/**` to **Redirect URLs**.
- Keep `http://localhost:3000/**` for local development.
- Keep these existing URLs allowlisted while old OAuth/email links may still be in use:
  - `https://evkap.live/auth/callback`
  - `https://passenger.evkap.live/auth/callback`
  - `https://driver.evkap.live/auth/callback`
  - `https://cadmin.evkap.live/auth/callback`
  - `https://organization.evkap.live/auth/callback`

Google/Facebook provider callback URLs remain the Supabase project's `https://<project-ref>.supabase.co/auth/v1/callback`; do not replace them with the EVkap URL.

If the API is hosted separately, include `https://accounts.evkap.live` in its `FRONTEND_ORIGINS` environment variable along with the other EVkap hosts.

### Workspace section URLs

Each role workspace keeps its selected dashboard section in the URL. Passenger and Driver workspaces use `/home`, `/map`, `/rides`, and `/safety`. Community Admin and Organization workspaces use `/home`, `/rides`, `/locations`, `/access-requests`, `/fleet`, `/routes`, and `/safety`. Opening a workspace root redirects to `/home`; refreshing a section URL restores that section.
