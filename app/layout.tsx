import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stockroom · Next.js Web Worker example",
  description: "Plan stock from twelve weeks of sales. Run a forecast in a Web Worker, reopen a saved sample and replay the same calculation in Node.js.",
  icons: { icon: "/crate.svg" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
