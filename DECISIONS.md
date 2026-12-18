# Architecture Decision Records (ADRs)

## ADR-001: Next.js App Router Full-Stack
- **Decision**: Use Next.js (TypeScript + Tailwind CSS) for both the React UI and backend API routes.
- **Rationale**: Keeps the project in a single Node.js runtime with zero CORS setup and native `FormData` upload handling.

## ADR-002: JSON Metadata Store + Local File Storage (`data/`)
- **Decision**: Store firmware metadata in `data/firmwares.json` and binaries in `data/uploads/`.
- **Rationale**: Avoids native C++ SQLite compilation dependencies on Windows while keeping uploaded binaries outside `public/`.

## ADR-003: Custom STK500v1 + Intel HEX Parser for Arduino Uno
- **Decision**: Implement STK500v1 and Intel HEX parsing directly in TypeScript over `navigator.serial`.
- **Rationale**: Supports both `.bin` and `.hex` files for ATmega328P (Optiboot) with full read-back verification and zero external native tools.
