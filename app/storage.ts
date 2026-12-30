import Dexie from "dexie";
import { useEffect, useRef, useState } from "react";
import type { Library } from "../lib/model";
import { sample } from "../lib/demo";

type User = { name: string; email: string; id: string };
type Snapshot = {
  library: Library;
  version: number;
  user: User | null;
  sharedName?: string;
  configured?: boolean;
};
const storage = new Dexie("linklist");
storage.version(1).stores({ snapshots: "key" });
const cache = storage.table("snapshots");
export async function request(url: string, method = "GET", body?: unknown) {
  const res = await fetch("/api/" + url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res
    .json()
    .catch(() => ({ message: "Unexpected server response." }));
  if (!res.ok)
    throw new Error(json.message || "Something went wrong. Please retry.");
  return json;
}
export function useLibrary(share?: string) {
  const [state, set] = useState<Snapshot>(),
    [failure, setFailure] = useState(""),
    [offline, setOffline] = useState(false),
    [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (share) {
          const result = await request("share/" + encodeURIComponent(share));
          if (active)
            set({
              user: null,
              version: 0,
              library: result.library,
              sharedName: result.name,
            });
          return;
        }
        const result = await request("library");
        if (!active) return;
        if (result.user) {
          set(result);
          await cache
            .put({ key: "signed-in", snapshot: result })
            .catch(() => {});
        } else {
          await cache.delete("signed-in").catch(() => {});
          const guest = await cache.get("guest").catch(() => null);
          if (active)
            set({
              ...(guest?.snapshot ?? {
                library: sample(),
                version: 0,
                user: null,
              }),
              configured: result.configured,
            });
        }
        setOffline(false);
      } catch (e) {
        if (!active) return;
        if (!share && e instanceof TypeError && !navigator.onLine) {
          const local =
            (await cache.get("signed-in").catch(() => null)) ??
            (await cache.get("guest").catch(() => null));
          set(local?.snapshot ?? { library: sample(), version: 0, user: null });
          setOffline(true);
        } else setFailure((e as Error).message);
      }
    }
    void load();
    // Refresh when the browser restores a tab that may predate sign-out.
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && !share) location.reload();
    };
    window.addEventListener("pageshow", restore);
    const disconnect = () => setOffline(true);
    const reconnect = () => {
      if (!saving.current) void load();
    };
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    if (
      process.env.NODE_ENV === "production" &&
      "serviceWorker" in navigator &&
      !share
    )
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      active = false;
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, [share]);
  async function save(library: Library) {
    if (!state || share || saving.current)
      throw Error("Please try again in a moment.");
    if (offline && state.user) throw Error("Reconnect to save changes.");
    saving.current = true;
    setBusy(true);
    try {
      const { user, version } = state;
      const result = user
        ? await request("library", "PUT", { library, version, owner: user.id })
        : { version: version + 1 };
      const next = { ...state, library, version: result.version };
      await cache
        .put({ key: user ? "signed-in" : "guest", snapshot: next })
        .catch(() => {
          if (!user) throw Error("Unable to save in this browser.");
        });
      set(next);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    await request("auth/sign-out", "POST", {});
    await cache.delete("signed-in").catch(() => {});
    sessionStorage.removeItem("demo");
    localStorage.setItem("linklist-auth", String(Date.now()));
    location.replace("/");
  }
  useEffect(() => {
    const reload = (e: StorageEvent) => {
      if (e.key === "linklist-auth" && !share) location.reload();
    };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, [share]);
  return { state, save, logout, offline, busy, failure };
}
