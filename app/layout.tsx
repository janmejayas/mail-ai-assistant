import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mail AI Assistant",
  description: "A mail client with an AI co-pilot that controls the UI",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
