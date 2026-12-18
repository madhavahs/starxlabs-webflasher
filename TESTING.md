# Testing & Verification

## Automated Tests (`vitest`)
- `src/lib/flashers/__tests__/intel-hex.test.ts`: Intel HEX parsing, extended linear address records, checksums, and 128-byte page padding.
- `src/lib/flashers/__tests__/stk500v1.test.ts`: Mocked Web Serial port verifying DTR/RTS reset, STK500v1 page programming, and flash verification.
- `src/lib/__tests__/auth-storage.test.ts`: Password verification, HMAC session token validation, firmware CRUD, and file extension enforcement.

## Commands
- `npx tsc --noEmit`
- `npm test`
- `npm run build`
