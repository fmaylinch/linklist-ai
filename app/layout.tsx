import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./styles.css";
export const metadata: Metadata = {
  title: "Linklist",
  description: "A personal collection of your favorite links.",
  icons: { icon: "/icon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
