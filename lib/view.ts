export const VIEW_KEY = "linklist-view";
export type ColumnView = "grid" | "list";

/** Grid is the default. Anything other than "list" falls back to it. */
export function parseColumnView(value: string | null | undefined): ColumnView {
  return value === "list" ? "list" : "grid";
}

export function readColumnView(
  storage: Pick<Storage, "getItem"> | null | undefined = globalThis.localStorage,
): ColumnView {
  try {
    return parseColumnView(storage?.getItem(VIEW_KEY));
  } catch {
    return "grid";
  }
}

export function writeColumnView(
  view: ColumnView,
  storage: Pick<Storage, "setItem"> | null | undefined = globalThis.localStorage,
) {
  try {
    storage?.setItem(VIEW_KEY, view);
  } catch {}
}

/** Runs before paint so a stored list view does not flash the grid. */
export const VIEW_BOOT =
  'try{var v=localStorage.getItem("' +
  VIEW_KEY +
  '");if(v==="list"||v==="grid")document.documentElement.setAttribute("data-view",v)}catch(e){}';
