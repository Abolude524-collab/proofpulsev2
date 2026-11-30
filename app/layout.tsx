import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "ProofPulse — Evidence, not guesswork.",
  description:
    "Turn a claim or a screenshot into a source-linked evidence brief. ProofPulse shows what the retrieved sources establish, what they do not, and what remains unknown.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
