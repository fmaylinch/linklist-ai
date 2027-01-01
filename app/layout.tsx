import type { Metadata } from "next";
import "@fontsource-variable/inter";
import { VIEW_BOOT } from "../lib/view";
import "./styles.css";
export const metadata: Metadata = {
  title: "MayLinks",
  description: "A personal library for your links.",
  applicationName: "MayLinks",
  appleWebApp: { title: "MayLinks" },
  openGraph: {
    title: "MayLinks",
    description: "A personal library for your links.",
  },
  icons: { icon: "/icon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: VIEW_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
