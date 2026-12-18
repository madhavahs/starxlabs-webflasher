export interface UsbDriverInfo {
  id: "cp210x" | "ch340" | "ftdi" | "espressif" | "arduino";
  vendorId: number;
  chipName: string;
  boardNote: string;
  requiresInstallOnWindows: boolean;
  localFileNames: string[];
  officialUrl: string;
}

export const USB_DRIVERS: UsbDriverInfo[] = [
  {
    id: "cp210x",
    vendorId: 0x10c4,
    chipName: "Silicon Labs CP210x (CP2102 / CP2104)",
    boardNote: "Common on ESP32 DevKit boards",
    requiresInstallOnWindows: true,
    localFileNames: ["cp210x.zip", "CP210x_Universal_Windows_Driver.zip", "cp210x.exe"],
    officialUrl: "https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers",
  },
  {
    id: "ch340",
    vendorId: 0x1a86,
    chipName: "WCH CH340 / CH341 / CH9102",
    boardNote: "Common on ESP32 and Arduino Uno clones",
    requiresInstallOnWindows: true,
    localFileNames: ["ch340.exe", "CH341SER.EXE", "ch340.zip", "CH341SER.ZIP"],
    officialUrl: "https://www.wch-ic.com/downloads/CH341SER_EXE.html",
  },
  {
    id: "ftdi",
    vendorId: 0x0403,
    chipName: "FTDI FT232R / FT2232",
    boardNote: "Common on FTDI USB-UART adapters",
    requiresInstallOnWindows: true,
    localFileNames: ["ftdi.exe", "ftdi.zip", "CDM_Setup.exe"],
    officialUrl: "https://ftdichip.com/drivers/vcp-drivers/",
  },
  {
    id: "espressif",
    vendorId: 0x303a,
    chipName: "Espressif Native USB-JTAG / Serial",
    boardNote: "ESP32-S2 / S3 / C3 / C6 (built-in OS driver)",
    requiresInstallOnWindows: false,
    localFileNames: [],
    officialUrl: "https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-guides/usb-otg-console.html",
  },
  {
    id: "arduino",
    vendorId: 0x2341,
    chipName: "Arduino Uno R3 (ATmega16U2)",
    boardNote: "Official Arduino Uno (built-in OS driver)",
    requiresInstallOnWindows: false,
    localFileNames: [],
    officialUrl: "https://support.arduino.cc/hc/en-us/articles/4401874331410",
  },
];

export function findDriverByVendorId(vendorId: number): UsbDriverInfo | null {
  return USB_DRIVERS.find((d) => d.vendorId === vendorId) ?? null;
}

export function findDriverById(id: string): UsbDriverInfo | null {
  return USB_DRIVERS.find((d) => d.id === id) ?? null;
}
