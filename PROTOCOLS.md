# Communication & Flashing Protocols

## ESP32 (Web Serial + `esptool-js`)
- **Transport**: USB-to-UART (CP210x, CH340, FTDI, or native USB-JTAG/Serial).
- **Baud Rates**: Initial ROM sync at `115200`, data transfer configurable by admin (`115200` / `230400` / `460800` / `921600`).
- **Parameters**: Admin-configured `flashOffset` (default `0x0`), `flashMode`, `flashFreq`, `flashSize`, `eraseAll`.

## Arduino Uno (Web Serial + STK500v1)
- **Target**: ATmega328P with Optiboot bootloader (`115200` baud default; `57600` for legacy).
- **Auto-Reset**: DTR/RTS pulse (`false` for 100ms -> `true` for 250ms).
- **Commands**: `STK_GET_SYNC` (`0x30`), `STK_ENTER_PROGMODE` (`0x50`), `STK_LOAD_ADDRESS` (`0x55`, word-addressed), `STK_PROG_PAGE` (`0x64`, 128-byte pages), `STK_READ_PAGE` (`0x74`), `STK_LEAVE_PROGMODE` (`0x51`).
- **Supported Formats**: Raw `.bin` (padded with `0xFF` to 128-byte pages) and Intel `.hex`.
