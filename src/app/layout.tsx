import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StarxLabs WebFlasher",
  description: "StarxLabs WebFlasher — Simple browser-based firmware flasher for ESP32 and Arduino Uno devices.",
  icons: {
    icon: "/logo.jpeg",
    apple: "/logo.jpeg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
