import Library from "./library";

// Start authentication while the client bundle downloads. Only the anonymous
// shell is cached by the service worker, never the result of this request.
const bootstrap = `
  let summary = false;
  try { summary = localStorage.getItem("library-cached") === "1" } catch {}
  window.libraryRequest = fetch("/api/library" + (summary ? "?summary=1" : "?sync=1"),
    { cache: "no-store" }).catch(() => null);
`;
export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
      <Library />
    </>
  );
}
