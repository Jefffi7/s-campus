import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/quicksand/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "S.Campus", template: "%s | S.Campus" },
  description: "Attendance, classrooms and equipment for students and faculty.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#22324a" };
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
