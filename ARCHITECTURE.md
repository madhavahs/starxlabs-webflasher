# Architecture Overview

## System Components
1. **End-User Flasher (`src/app/page.tsx`)**:
   - Minimal 3-step browser interface: Select Firmware -> Connect USB Port -> Flash Firmware.
   - Hides all source code, flash offsets, baud rates, chip flags, and binary download links.
2. **Admin Dashboard (`src/app/admin/page.tsx`)**:
   - Password-protected (`/api/auth/*`) management interface.
   - Uploads `.bin` (ESP32 / Arduino Uno) and `.hex` (Arduino Uno) files and configures per-firmware flash parameters.
3. **Server API & Storage (`src/lib/storage.ts`, `src/lib/auth.ts`, `src/app/api/*`)**:
   - Firmware metadata stored in `data/firmwares.json` using atomic temp-file writes.
   - Binary/HEX payloads stored outside `public/` in `data/uploads/` and served only via `/api/firmwares/[id]/payload` with `Cache-Control: no-store`.
   - Admin sessions use HMAC-SHA256 signed `httpOnly` cookies.
4. **Browser Flasher Engines (`src/lib/flashers/*`)**:
   - **ESP32**: `esptool-js` (`ESPLoader` + `Transport`) over Web Serial API.
   - **Arduino Uno**: Custom STK500v1 + Intel HEX parser (`stk500v1.ts`, `intel-hex.ts`) over Web Serial API.
