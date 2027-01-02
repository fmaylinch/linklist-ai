import type { Metadata } from "next";
import "@fontsource-variable/inter";
import { siteUrl } from "../lib/site";
import { VIEW_BOOT } from "../lib/view";
import "./styles.css";

const title = "MayLinks";
const description = "A personal library for your links.";
const preview = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "MayLinks",
};

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title,
  description,
  applicationName: title,
  appleWebApp: { title },
  openGraph: {
    type: "website",
    siteName: title,
    title,
    description,
    images: [preview],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [preview],
  },
  icons: { icon: "/icon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              VIEW_BOOT +
              ';try{document.documentElement.dataset.theme=localStorage.getItem("theme")||"system"}catch{}',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
