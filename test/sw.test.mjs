import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../lib/sw.js", import.meta.url), "utf8");

function loadWorker({ version = "0.4.27", build = "build-abc" } = {}) {
  const listeners = {};
  const stores = new Map();
  let claimed = false;
  let skipped = false;
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async match(id) {
          return store.get(typeof id === "string" ? id : id.url);
        },
        async put(id, res) {
          store.set(typeof id === "string" ? id : id.url, res);
        },
        async addAll() {},
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name) {
      return stores.delete(name);
    },
  };
  const self = {
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
    async skipWaiting() {
      skipped = true;
    },
    clients: {
      async claim() {
        claimed = true;
      },
    },
  };
  vm.runInNewContext(
    source.replaceAll("__VERSION__", version).replaceAll("__BUILD__", build),
    {
      self,
      caches,
      location: { origin: "https://may-links.example" },
      URL,
      fetch: async () => ({
        ok: true,
        clone() {
          return this;
        },
        async text() {
          return "";
        },
      }),
    },
  );
  return {
    listeners,
    stores,
    get claimed() {
      return claimed;
    },
    get skipped() {
      return skipped;
    },
    key: `linklist-shell-${version}-${build}`,
  };
}

async function dispatch(handler) {
  let pending = Promise.resolve();
  handler({
    waitUntil(value) {
      pending = Promise.resolve(value);
    },
  });
  await pending;
}

test("activate deletes caches outside the current version allowlist, then claims clients", async () => {
  const worker = loadWorker();
  await worker.stores.set("linklist-shell-v1", new Map());
  await worker.stores.set("linklist-shell-0.4.26-old", new Map());
  await worker.stores.set(worker.key, new Map([["/", "shell"]]));
  await worker.stores.set("unrelated", new Map());
  await dispatch(worker.listeners.activate);
  assert.deepEqual([...worker.stores.keys()], [worker.key]);
  assert.equal(worker.claimed, true);
});

test("install precaches into the versioned shell cache and skipWaiting", async () => {
  const worker = loadWorker({ version: "1.2.3", build: "next-build" });
  await dispatch(worker.listeners.install);
  assert.equal(worker.stores.has("linklist-shell-1.2.3-next-build"), true);
  assert.equal(worker.skipped, true);
});
