# StarxLabs WebFlasher

Browser-based firmware flasher for **ESP32** (`.bin`) and **Arduino Uno** (`.bin` / `.hex`) using the **Web Serial API**.

## Features
- **Admin Portal (`/admin`)**: Password-protected dashboard to upload `.bin` / `.hex` files with automatic board & flash configuration detection and custom shareable URL slugs (`/flash/<slug>`).
- **Isolated User Links (`/flash/[id]`)**: Clean 2-step flashing page showing only the selected firmware, USB driver detection/download helper, and connection instructions.
- **No Source Code Exposed**: Firmware binaries are stored outside `public/` (in `data/uploads/` or Vercel Blob) and streamed only at flash time.

## Quick Start (Local)

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set your secrets:
   ```bash
   cp .env.example .env.local
   ```
   Update `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET`.

3. Run in development:
   ```bash
   npm run dev
   ```
   Or build and run in production:
   ```bash
   npm run build
   npm start
   ```

4. Optional (Windows self-hosting with HTTPS tunnel):
   ```powershell
   npm run start:public
   ```

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it into **Vercel**.
2. In your Vercel project, go to **Storage** -> **Create Database** -> **Blob** and connect a Blob store (this automatically sets `BLOB_READ_WRITE_TOKEN`).
   - Supports files up to **16 MB** via automatic client-side direct Blob upload for files > 4 MB and streaming binary downloads (`/api/firmwares/[id]/payload?raw=1`).
   - Without `BLOB_READ_WRITE_TOKEN`, Vercel falls back to temporary `/tmp` storage (ephemeral).
3. Set Environment Variables in Vercel:
   - `ADMIN_PASSWORD`: your admin password
   - `ADMIN_SESSION_SECRET`: a long random secret string
4. Deploy. `vercel.json` configures 60s function timeouts for API routes.

## Deploying to Render

This repository includes a `render.yaml` Blueprint:

1. In **Render**, click **New** -> **Blueprint** and select this repository.
2. Render will provision:
   - A Node.js Web Service (`npm ci && npm run build` / `npm run start`)
   - Health check at `/api/health`
   - A 1 GB Persistent Disk mounted at `/var/data` (`WEBFLASHER_DATA_DIR=/var/data`)
   - Auto-generated `ADMIN_SESSION_SECRET`
3. Enter your `ADMIN_PASSWORD` when prompted and deploy.
   - *(Note: If deploying on Render's Free tier without a Persistent Disk, remove the `disk` section from `render.yaml` and set `BLOB_READ_WRITE_TOKEN` for persistent storage.)*

## Tests
```bash
npm test
```
