import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, Zilla_Slab } from "next/font/google";
import "./globals.css";

const display = Zilla_Slab({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-display" });
const body = Barlow_Semi_Condensed({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-body" });

export const metadata: Metadata = {
  title: { default: "Bumpers", template: "%s · Bumpers" },
  description: "Pool games you can play in your browser: Golf and Rocket Run-Out.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0e1714",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
