# StarxLabs WebFlasher — Reference

## Routes
| Route | Audience | Purpose |
| --- | --- | --- |
| `/` | End users | Public firmware catalog & Web Serial flasher (`src/app/page.tsx`) |
| `/flash/<slug>` | End users | Isolated single-firmware flasher (`src/app/flash/[id]/page.tsx`) |
| `/admin` | Administrators | Password-protected firmware management portal (`src/app/admin/page.tsx`) |

## Key API Endpoints
| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Health check returning `ok`, active `storageMode`, and `timestamp` |
| `GET /api/firmwares` | List enabled public firmware profiles (no internal config/paths) |
| `GET /api/firmwares/[id]` | Get a single enabled public firmware profile by ID or slug |
| `GET /api/firmwares/[id]/payload` | Stream or return firmware binary/HEX payload at flash time |
| `POST /api/auth/login` | Admin login (sets `httpOnly` HMAC-SHA256 session cookie) |
| `POST /api/auth/logout` | Admin logout |
| `GET /api/auth/me` | Check current admin session |
| `GET / POST /api/admin/firmwares` | List all or create firmware profiles (admin only) |
| `PATCH / DELETE /api/admin/firmwares/[id]` | Update or delete firmware profile (admin only) |
| `POST /api/admin/blob-upload` | Direct client-side Vercel Blob upload handler for files > 4 MB |
| `GET /api/drivers` & `/api/drivers/[id]` | USB-to-Serial driver metadata and installer downloads |

## Environment Variables
| Variable | Required | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Yes | Admin dashboard password |
| `ADMIN_SESSION_SECRET` | Yes | Long random secret for signing admin session cookies |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob | Token for persistent Vercel Blob storage (`BLOB_STORE_ID` also supported) |
| `WEBFLASHER_DATA_DIR` | Render / Custom | Persistent directory for `firmwares.json` and `uploads/` (defaults to `./data`) |
| `NEXT_PUBLIC_FLASHER_BASE_URL` | Optional | Override base URL used when copying share links in `/admin` |

## Hosting & Deployment (Vercel)

### 1. Commit and Push to GitHub
```powershell
git add src/app/page.tsx src/app/api/firmwares/route.ts
git commit -m "Separate public user flasher at / from /admin"
git push origin main
```

### 2. Vercel Project Configuration
- **Environment Variables**: Set `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET`.
- **Blob Storage**: Connect a Vercel Blob store in **Storage → Create Database → Blob** (`BLOB_READ_WRITE_TOKEN` / `BLOB_STORE_ID`) so uploaded `.bin`/`.hex` firmwares persist across deployments.
- **Function Timeout**: `vercel.json` sets `maxDuration: 60` for `src/app/api/**/*.ts`.

### 3. Verify Live Deployment
- `https://starxlabs-webflasher.vercel.app/api/health` — confirm `"ok": true` and `"storageMode": "vercel-blob"`
- `https://starxlabs-webflasher.vercel.app/` — public user flasher catalog
- `https://starxlabs-webflasher.vercel.app/flash/<slug>` — single-firmware user page
- `https://starxlabs-webflasher.vercel.app/admin` — admin login & dashboard

## Local Verification Commands
```powershell
npx tsc --noEmit
npm test
npm run build
```
