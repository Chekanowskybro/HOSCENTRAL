import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "HOS CENTRAL | Adolestar", description: "Head of State Operations — Adolestar" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}