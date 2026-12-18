# StarxLabs WebFlasher

Browser-based firmware flasher for **ESP32** (`.bin`) and **Arduino Uno** (`.bin` / `.hex`) using the **Web Serial API**.

## Features
- **Admin Portal (`/admin`)**: Password-protected dashboard to upload `.bin` / `.hex` files with automatic board & flash configuration detection and custom shareable URL slugs (`/flash/<slug>`).
- **Isolated User Links (`/flash/[id]`)**: Clean 2-step flashing page showing only the selected firmware, USB driver detection/download helper, and connection instructions.
- **No Source Code Exposed**: Firmware binaries are stored outside `public/` in `data/uploads/` and streamed only at flash time.

## Quick Start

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

## Tests
```bash
npm test
```
