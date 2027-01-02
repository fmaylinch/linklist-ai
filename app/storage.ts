import Dexie from "dexie";
import { useEffect, useRef, useState } from "react";
import {
  applyOrder,
  changeTag,
  deleteTag,
  librarySchema,
  withItem,
  type Item,
  type Library,
  type Saved,
  type Tag,
} from "../lib/model";
import { sample } from "../lib/demo";

type User = { email: string; id: string; username: string };
type Snapshot = {
  library: Library;
  user: User | null;
  revision?: string;
  sharedName?: string;
  configured?: boolean;
};
export type LibraryAPI = {
  upsertItem: (item: Item) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  upsertTag: (tag: Tag, old?: string) => Promise<void>;
  deleteTag: (name: string) => Promise<void>;
  upsertFilter: (filter: Saved) => Promise<Saved>;
  deleteFilter: (id: string) => Promise<void>;
  reorderTags: (names: string[]) => Promise<void>;
  reorderFilters: (ids: string[]) => Promise<void>;
};
declare global {
  interface Window {
    libraryRequest?: Promise<Response | null>;
  }
}
const storage = new Dexie("linklist");
storage.version(1).stores({ snapshots: "key" });
const cache = storage.table("snapshots");
async function cached(key: string): Promise<Snapshot | undefined> {
  const entry = await cache.get(key).catch(() => null);
  if (entry?.snapshot)
    return {
      ...entry.snapshot,
      library: librarySchema.parse(entry.snapshot.library),
    };
}
export async function request(url: string, method = "GET", body?: unknown) {
  const res = await fetch("/api/" + url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return readResponse(res);
}
async function readResponse(res: Response) {
  const json = await res
    .json()
    .catch(() => ({ message: "Unexpected server response." }));
  if (!res.ok)
    throw new Error(json.message || "Something went wrong. Please retry.");
  return json;
}
async function initialRequest() {
  const pending = window.libraryRequest;
  delete window.libraryRequest;
  if (!pending) return request("library?sync=1");
  const response = await pending;
  if (!response) throw new TypeError("Could not reach the library.");
  return readResponse(response);
}

async function clearPrivateCache() {
  localStorage.removeItem("library-cached");
  await cache.delete("signed-in").catch(() => {});
}

export type PublicShare = "unavailable" | { username: string; slug: string };
export function useLibrary(share?: PublicShare) {
  const [state, set] = useState<Snapshot>(),
    [failure, setFailure] = useState(""),
    [offline, setOffline] = useState(false);
  const saving = useRef(false);
  const generation = useRef(0);
  const shareKey =
    share === "unavailable"
      ? "unavailable"
      : share
        ? share.username + "/" + share.slug
        : "";
  useEffect(() => {
    let active = true;
    async function load() {
      const current = ++generation.current;
      const valid = () => active && generation.current === current;
      try {
        if (share === "unavailable") {
          setFailure("This link is private or no longer available.");
          return;
        }
        if (share) {
          const result = await request(
            "u/" +
              encodeURIComponent(share.username) +
              "/" +
              encodeURIComponent(share.slug),
          );
          if (valid())
            set({
              user: null,
              library: result.library,
              sharedName: result.name,
            });
          return;
        }
        const local = cached("signed-in").catch(() => undefined);
        let result = await initialRequest();
        if (!valid()) return;
        if (result.user && !result.library) {
          const snapshot = await local;
          if (!valid()) return;
          const verified =
            snapshot?.user && snapshot.user.id === result.user.id
              ? snapshot
              : undefined;
          if (verified) {
            set({ ...verified, user: result.user });
            setOffline(false);
          } else await clearPrivateCache();

          // The session is checked again on sync. Never send a different
          // user's revision or reuse their data after an account switch.
          result = await readResponse(
            await fetch("/api/library?sync=1", {
              cache: "no-store",
              headers: verified?.revision
                ? { "X-Library-Revision": verified.revision }
                : {},
            }),
          );
          if (!valid()) return;
          if (
            verified &&
            result.user &&
            !result.library &&
            result.revision === verified.revision &&
            result.user.id === verified.user?.id
          )
            return;
        }
        if (result.user) {
          const next = {
            user: result.user,
            revision: result.revision,
            library: librarySchema.parse(result.library),
          };
          set(next);
          await cache
            .put({ key: "signed-in", snapshot: next })
            .then(() => localStorage.setItem("library-cached", "1"))
            .catch(() => {});
        } else {
          await clearPrivateCache();
          const guest = await cached("guest");
          if (valid())
            set({
              ...(guest ?? {
                library: sample(),
                user: null,
              }),
              configured: result.configured,
            });
        }
        setOffline(false);
      } catch (e) {
        if (!valid()) return;
        if (!share && e instanceof TypeError && !navigator.onLine) {
          const local =
            (await cached("signed-in").catch(() => undefined)) ??
            (await cached("guest"));
          if (!valid()) return;
          set(local ?? { library: sample(), user: null });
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
  }, [shareKey]);

  async function commit(next: Library) {
    // mutate holds saving.current around remote+commit; ignore it here.
    if (!state || share) throw Error("Please try again in a moment.");
    if (offline && state.user) throw Error("Reconnect to save changes.");
    const snapshot = { ...state, library: next, revision: undefined };
    await cache
      .put({
        key: state.user ? "signed-in" : "guest",
        snapshot,
      })
      .catch(() => {
        if (!state.user) throw Error("Unable to save in this browser.");
      });
    set(snapshot);
  }

  async function mutate(
    remote: () => Promise<unknown>,
    apply: (library: Library) => Library,
  ) {
    if (!state || share || saving.current)
      throw Error("Please try again in a moment.");
    if (offline && state.user) throw Error("Reconnect to save changes.");
    generation.current++;
    saving.current = true;
    try {
      if (state.user) await remote();
      await commit(apply(state.library));
    } finally {
      saving.current = false;
    }
  }

  async function reorder(
    remote: () => Promise<unknown>,
    apply: (library: Library) => Library,
  ) {
    if (!state || share || saving.current)
      throw Error("Please try again in a moment.");
    if (offline && state.user) throw Error("Reconnect to save changes.");
    const previous = state.library;
    generation.current++;
    saving.current = true;
    try {
      await commit(apply(previous));
      if (state.user) await remote();
    } catch (error) {
      await commit(previous).catch(() => {});
      throw error;
    } finally {
      saving.current = false;
    }
  }

  const api: LibraryAPI = {
    upsertItem: (item) =>
      mutate(
        () => request("items", "PUT", item),
        (lib) => withItem(lib, item),
      ),
    deleteItem: (id) =>
      mutate(
        () => request("items", "DELETE", { id }),
        (lib) => ({
          ...lib,
          items: lib.items.filter((item) => item.id !== id),
        }),
      ),
    upsertTag: (tag, old) =>
      mutate(
        () => request("tags", "PUT", old ? { ...tag, old } : tag),
        (lib) => changeTag(lib, tag, old),
      ),
    deleteTag: (name) =>
      mutate(
        () => request("tags", "DELETE", { name }),
        (lib) => deleteTag(lib, name).library,
      ),
    upsertFilter: async (filter) => {
      if (!state || share || saving.current)
        throw Error("Please try again in a moment.");
      if (offline && state.user) throw Error("Reconnect to save changes.");
      generation.current++;
      saving.current = true;
      try {
        const saved = state.user
          ? ((await request("filters", "PUT", filter)) as Saved)
          : filter;
        await commit({
          ...state.library,
          filters: state.library.filters.some((f) => f.id === saved.id)
            ? state.library.filters.map((f) => (f.id === saved.id ? saved : f))
            : [...state.library.filters, saved],
        });
        return saved;
      } finally {
        saving.current = false;
      }
    },
    deleteFilter: (id) =>
      mutate(
        () => request("filters", "DELETE", { id }),
        (lib) => ({
          ...lib,
          filters: lib.filters.filter((f) => f.id !== id),
        }),
      ),
    reorderTags: (names) =>
      reorder(
        () => request("tags/order", "PUT", { names }),
        (lib) => ({
          ...lib,
          tags: applyOrder(lib.tags, names, (tag) => tag.name),
        }),
      ),
    reorderFilters: (ids) =>
      reorder(
        () => request("filters/order", "PUT", { ids }),
        (lib) => ({
          ...lib,
          filters: applyOrder(lib.filters, ids, (filter) => filter.id),
        }),
      ),
  };

  async function renameUsername(username: string) {
    if (!state?.user) throw Error("Sign in to change your username.");
    generation.current++;
    const snapshot = { ...state, user: { ...state.user, username } };
    set(snapshot);
    await cache.put({ key: "signed-in", snapshot }).catch(() => {});
  }
  async function logout() {
    await request("auth/sign-out", "POST", {});
    generation.current++;
    await clearPrivateCache();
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
  }, [shareKey]);
  return { state, api, logout, renameUsername, offline, failure };
}
