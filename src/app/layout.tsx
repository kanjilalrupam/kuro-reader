import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KuroReader — Unified Manga & Manhwa Reader",
  description:
    "Tachiyomi-inspired multi-source online Manga and Manhwa reader with Webtoon, RTL/LTR, and Global Search.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-zinc-950 text-zinc-100 flex flex-col selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}