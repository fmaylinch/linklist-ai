"use client";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
const useClientLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
import { flushSync } from "react-dom";
import { LazyMotion, MotionConfig } from "motion/react";
import * as motion from "motion/react-m";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  Globe,
  Grid2X2,
  Link2,
  List,
  Lock,
  Menu,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { Welcome } from "./welcome";
import {
  chipRowMode,
  compareItems,
  itemSorts,
  match,
  orQueryTag,
  orderByIds,
  parseQuery,
  queryHasTag,
  shuffleItems,
  sortArrow,
  sortItemTags,
  toggleQueryTag,
  updateTagQuery,
  type Item,
  type Saved,
  type Tag,
} from "../lib/model";
import {
  PRESS_MS,
  armHold,
  beginHold,
  cancelHold,
  fireHold,
  moveHold,
  releaseChipHold,
  releaseHold,
  type Hold,
} from "../lib/press";
import { readColumnView, writeColumnView, type ColumnView } from "../lib/view";
import { useLibrary, type PublicShare } from "./storage";
import { SortableList, SortableRow } from "./reorder";
import { Brand, Cover, Lightbox, Mark, Modal, errorText } from "./ui";
import { LibrarySkeleton } from "./skeleton";
import { Account } from "./account";

const loadMotion = () => import("./motion-features").then((m) => m.default);
const FilterForm = lazy(() =>
  import("./forms").then((m) => ({ default: m.FilterForm })),
);
const TagForm = lazy(() =>
  import("./forms").then((m) => ({ default: m.TagForm })),
);
const ItemForm = lazy(() =>
  import("./forms").then((m) => ({ default: m.ItemForm })),
);

const ApiTokens = lazy(() =>
  import("./forms").then((m) => ({ default: m.ApiTokens })),
);
const UsernameField = lazy(() =>
  import("./forms").then((m) => ({ default: m.UsernameField })),
);
type Panel = "account" | "login" | "item" | "filter" | "tag";
export default function Library({ share }: { share?: PublicShare }) {
  const { state, api, logout, renameUsername, offline, failure } =
    useLibrary(share);
  const [query, search] = useState(""),
    [selected, select] = useState(""),
    [limitTags, limit] = useState(true);
  const [detailId, view] = useState<string>(),
    [editing, edit] = useState<Item>(),
    [tag, tagEdit] = useState<Tag>(),
    [filter, filterEdit] = useState<Saved>();
  const detail = state?.library.items.find((item) => item.id === detailId);
  const [panel, show] = useState<Panel>(),
    [drawer, menu] = useState(false),
    [grid, tiles] = useState(true),
    [sort, order] = useState<(typeof itemSorts)[number]>("Recently added"),
    [reversed, setReversed] = useState(false),
    [sortOpen, setSortOpen] = useState(false),
    [shuffleIds, setShuffleIds] = useState<string[]>([]);
  const [theme, paint] = useState("system"),
    [error, fail] = useState("");
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    // Keep editors available offline once the worker can cache them.
    if (
      (!demo && !state?.user) ||
      share ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    )
      return;
    void navigator.serviceWorker.ready
      .then(() => import("./forms"))
      .catch(() => {});
  }, [demo, share, state?.user?.id]);
  const [incoming, setIncoming] = useState("");
  const [lightbox, setLightbox] = useState(false);
  const [armed, setArmed] = useState("");
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (share || !state) return;
    const params = new URLSearchParams(location.search);
    const source =
      params.get("url") ||
      params.get("text") ||
      sessionStorage.getItem("incoming") ||
      "";
    if (state?.user) sessionStorage.removeItem("incoming");
    const url = source.match(/https?:\/\/[^\s]+/i)?.[0];
    if (url) {
      if (!state?.user) sessionStorage.setItem("incoming", url);
      setIncoming(url);
      show("item");
      history.replaceState(null, "", "/");
    }
  }, [share, state?.user?.id, !!state]);
  const input = useRef<HTMLInputElement>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chipHold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chipHeld = useRef(false);
  const press = useRef<(Hold & { id: string }) | null>(null);
  const chipPress = useRef<(Hold & { name: string }) | null>(null);
  const skipOpen = useRef(false);
  const heroTap = useRef<{ x: number; y: number; t: number } | null>(null);
  const [chipArmed, setChipArmed] = useState("");
  const chooseView = (view: ColumnView) => {
    tiles(view === "grid");
    document.documentElement.dataset.view = view;
    writeColumnView(view);
  };
  useClientLayoutEffect(() => {
    chooseView(readColumnView());
    setDemo(sessionStorage.getItem("demo") === "1");
  }, []);
  const chooseTheme = (t: string) => {
    paint(t);
    document.documentElement.dataset.theme = t;
    localStorage.setItem("theme", t);
  };
  useEffect(() => {
    chooseTheme(localStorage.getItem("theme") || "system");
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        menu(false);
        setSortOpen(false);
      }
      if (
        e.key === "/" &&
        !panel &&
        !detail &&
        !/INPUT|TEXTAREA/.test((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [panel, detail]);
  useEffect(() => {
    if (!sortOpen) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".sortMenu")) setSortOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [sortOpen]);
  function transition(item?: Item) {
    const change = () => flushSync(() => view(item?.id));
    const card = document.getElementById("card-" + (item ?? detail)?.id);
    if (
      !card ||
      !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return change();
    card.dataset.moving = "true";
    const animation = document.startViewTransition(change);
    animation.finished.finally(() => delete card.dataset.moving);
  }
  useEffect(() => {
    if (!detail) return;
    const back = () => transition();
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  });
  if (failure)
    return (
      <main className="loading">
        <Brand />
        <p>{failure}</p>
        <a className="primary" href="/">
          Go to library
        </a>
      </main>
    );
  if (!state) return <LibrarySkeleton />;
  const { library: lib, user } = state;
  const guest = !user && !share;
  if (guest && !demo && !offline)
    return (
      <Welcome
        available={!!state.configured}
        explore={() => {
          sessionStorage.setItem("demo", "1");
          setDemo(true);
        }}
      />
    );
  const tags = new Map(lib.tags.map((t) => [t.name, t]));
  const counts = new Map<string, number>();
  lib.items.forEach((i) =>
    i.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)),
  );
  const active = lib.filters.find((f) => f.id === selected);
  const matched = lib.items.filter((item) => match(item, query));
  const results =
    sort === "Shuffle"
      ? orderByIds(matched, shuffleIds)
      : matched.sort((a, b) => compareItems(a, b, sort, reversed));
  const direction = sortArrow(sort, reversed);
  function chooseSort(value: (typeof itemSorts)[number]) {
    if (value === "Shuffle") {
      setShuffleIds(shuffleItems(matched).map((item) => item.id));
      setReversed(false);
    } else if (value === sort) setReversed((current) => !current);
    else setReversed(false);
    order(value);
    setSortOpen(false);
  }
  const filtered = parseQuery(query).length > 0;
  const row = chipRowMode({
    share: !!share,
    focused,
    query,
    filters: lib.filters,
  });
  const heading = share
    ? filtered
      ? "Items"
      : state.sharedName || "Shared items"
    : active?.name || (filtered ? "Items" : "All items");
  const countLabel = filtered
    ? results.length + "/" + lib.items.length
    : String(results.length);
  const sharedBy = share && share !== "unavailable" ? share.username : "";
  const byline = sharedBy ? (
    <p className="shareByline">
      Shared by{" "}
      <a href={"/u/" + sharedBy} target="_blank" rel="noopener">
        @{sharedBy}
      </a>
    </p>
  ) : null;
  const titleBlock = () => (
    <div className="headingTitle">
      {byline}
      <div className="headingLine">
        <h1>{heading}</h1>
        <span>{countLabel}</span>
      </div>
    </div>
  );
  function apply(f?: Saved) {
    select(f?.id || "");
    search(f?.query || "");
    menu(false);
    input.current?.blur();
    setFocused(false);
    window.scrollTo(0, 0);
  }
  function pickFilter(f: Saved) {
    if (row.activeId === f.id) apply();
    else apply(f);
  }
  function changeQuery(value: string) {
    search(value);
    select("");
    window.scrollTo(0, 0);
  }
  function toggle(name: string) {
    menu(false);
    changeQuery(toggleQueryTag(query, name));
  }
  function orTag(name: string) {
    menu(false);
    changeQuery(orQueryTag(query, name));
  }
  function cancelChipPress() {
    clearTimeout(chipHold.current);
    if (!chipPress.current || chipPress.current.fired) return;
    chipPress.current = {
      ...cancelHold(chipPress.current),
      name: chipPress.current.name,
    };
    chipHeld.current = true;
    setChipArmed("");
  }
  // Blurring search can swap tags for saved filters before the click arrives.
  // Some touch browsers also send a compatibility mousedown after pointerup.
  function keepSearchFocus(event: React.MouseEvent) {
    if (event.button === 0 && document.activeElement === input.current)
      event.preventDefault();
  }
  function startToolbarPress(
    name: string,
    event: React.PointerEvent<HTMLButtonElement>,
  ) {
    // Mobile browsers can target a nearby button even when the finger
    // landed in the gap. The later click already has adjusted coordinates.
    if (event.pointerType === "touch") {
      const { left, right, top, bottom } =
        event.currentTarget.getBoundingClientRect();
      if (
        event.clientX < left ||
        event.clientX >= right ||
        event.clientY < top ||
        event.clientY >= bottom
      ) {
        chipHeld.current = true;
        return;
      }
    }
    startChipPress(name, event);
  }
  function startChipPress(
    name: string,
    e: React.PointerEvent,
    onFire?: () => void,
  ) {
    clearTimeout(chipHold.current);
    chipHeld.current = false;
    chipPress.current = { ...beginHold(e.clientX, e.clientY), name };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    chipHold.current = setTimeout(() => {
      const current = chipPress.current;
      if (!current || current.name !== name) return;
      chipPress.current = { ...fireHold(current), name };
      if (!chipPress.current.fired) return;
      chipHeld.current = true;
      setChipArmed(name);
      navigator.vibrate?.(12);
      orTag(name);
      onFire?.();
    }, PRESS_MS);
  }
  function moveChipPress(e: React.PointerEvent) {
    const current = chipPress.current;
    if (!current || current.fired) return;
    chipPress.current = {
      ...moveHold(current, e.clientX, e.clientY),
      name: current.name,
    };
    if (!chipPress.current.moved) return;
    chipHeld.current = true;
    clearTimeout(chipHold.current);
    setChipArmed("");
  }
  function endChipPress() {
    const result = releaseChipHold(chipPress.current);
    clearTimeout(chipHold.current);
    chipPress.current = null;
    setChipArmed("");
    if (result.suppressClick) chipHeld.current = true;
  }
  function chipClass(name: string, extra = "") {
    return [
      extra,
      queryHasTag(query, name) ? "on" : "",
      chipArmed === name ? "armed" : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  function close() {
    setIncoming("");
    show(undefined);
    fail("");
  }
  function login() {
    menu(false);
    show("login");
  }
  function editItem(i?: Item) {
    edit(i);
    show("item");
  }
  function editFilter(f?: Saved) {
    filterEdit(f);
    show("filter");
    menu(false);
  }
  function editTag(t?: Tag) {
    tagEdit(t);
    show("tag");
    menu(false);
  }
  function open(item: Item) {
    if (skipOpen.current) {
      skipOpen.current = false;
      return;
    }
    history.pushState({ detail: item.id }, "", location.href);
    transition(item);
  }
  const leave = () => {
    setLightbox(false);
    if (history.state?.detail) history.back();
    else transition();
  };
  function cancelPress() {
    clearTimeout(hold.current);
    if (press.current)
      press.current = { ...cancelHold(press.current), id: press.current.id };
    skipOpen.current = true;
    setArmed("");
    cancelChipPress();
  }
  function startPress(item: Item, e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest(".chips")) return;
    clearTimeout(hold.current);
    skipOpen.current = false;
    press.current = { ...beginHold(e.clientX, e.clientY), id: item.id };
    hold.current = setTimeout(() => {
      const current = press.current;
      if (!current || current.id !== item.id) return;
      press.current = { ...armHold(current), id: item.id };
      if (!press.current.ready) return;
      setArmed(item.id);
      navigator.vibrate?.(12);
    }, PRESS_MS);
  }
  function movePress(e: React.PointerEvent) {
    const current = press.current;
    if (!current) return;
    press.current = {
      ...moveHold(current, e.clientX, e.clientY),
      id: current.id,
    };
    if (!press.current.moved) return;
    skipOpen.current = true;
    clearTimeout(hold.current);
    setArmed("");
  }
  function endPress(item: Item, e: React.PointerEvent) {
    const current = press.current;
    const result = releaseHold(current);
    clearTimeout(hold.current);
    press.current = null;
    setArmed("");
    if (result.suppressClick) skipOpen.current = true;
    if (!current || current.id !== item.id || !result.fire) return;
    const url = item.links[0]?.url;
    if (!url) return;
    e.preventDefault();
    window.open(url, "_blank", "noopener");
  }
  function chips(item: Item, compact = true) {
    return (
      <div className="chips">
        {sortItemTags(item.tags, lib.tags).map((n) => (
          <button
            type="button"
            className={chipClass(n, compact ? "pill" : "soft")}
            aria-label={"Filter by " + n}
            aria-pressed={queryHasTag(query, n)}
            key={n}
            title={n}
            onPointerDown={(e) =>
              startChipPress(n, e, compact ? undefined : leave)
            }
            onPointerMove={moveChipPress}
            onPointerUp={() => endChipPress()}
            onPointerCancel={cancelChipPress}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (chipHeld.current) {
                chipHeld.current = false;
                return;
              }
              if (!compact) leave();
              toggle(n);
            }}
          >
            <Mark compact={compact} tag={tags.get(n) ?? { name: n }} />
          </button>
        ))}
      </div>
    );
  }
  const editor = { lib, api, close };
  const profile = (
    <button
      className="avatar"
      aria-label="Account and appearance"
      onClick={() => show("account")}
    >
      {user ? (
        (user.username || "").slice(0, 2).toUpperCase()
      ) : (
        <UserRound size={19} />
      )}
    </button>
  );
  return (
    <MotionConfig reducedMotion="user">
      <div className="shell">
        {drawer && (
          <button
            aria-label="Close menu"
            onClick={() => menu(false)}
            className="drawerBg"
          />
        )}
        <aside className={drawer ? "open" : ""}>
          <div className="row between">
            <Brand />
            <button
              className="mobile square"
              onClick={() => menu(false)}
              aria-label="Close"
            >
              <X />
            </button>
          </div>
          <div className="navscroll">
            <button
              className={"nav " + (!selected ? "active" : "")}
              onClick={() => apply()}
            >
              <Grid2X2 />
              {share ? "Shared items" : "All items"}
            </button>
            {!share && (
              <>
                <div className="caption">
                  Saved filters
                  <button aria-label="New filter" onClick={() => editFilter()}>
                    <Plus />
                  </button>
                </div>
                <SortableList
                  ids={lib.filters.map((f) => f.id)}
                  onReorder={(ids) =>
                    api.reorderFilters(ids).catch((e) => fail(errorText(e)))
                  }
                >
                  {lib.filters.map((f) => (
                    <SortableRow
                      key={f.id}
                      id={f.id}
                      className={
                        "navrow " + (selected === f.id ? "active" : "")
                      }
                      label={f.name}
                    >
                      {(handle) => (
                        <>
                          {handle}
                          <button className="main" onClick={() => apply(f)}>
                            {f.icon || f.color ? (
                              <Mark
                                tag={{
                                  name: f.name,
                                  icon: f.icon,
                                  color: f.color,
                                }}
                              />
                            ) : (
                              <>
                                <Bookmark />
                                <span>{f.name}</span>
                              </>
                            )}
                            {f.shared && <Globe size={15} />}
                          </button>
                          <button
                            className="edit"
                            aria-label={"Manage " + f.name}
                            onClick={() => editFilter(f)}
                          >
                            <Ellipsis size={17} />
                          </button>
                        </>
                      )}
                    </SortableRow>
                  ))}
                </SortableList>
                {!lib.filters.length && (
                  <p className="hint">Save a search to find it here.</p>
                )}
              </>
            )}
            <div className="caption">
              Tags
              {!share && (
                <button aria-label="New tag" onClick={() => editTag()}>
                  <Plus />
                </button>
              )}
            </div>
            <SortableList
              ids={lib.tags
                .slice(0, !share && limitTags ? 6 : undefined)
                .map((t) => t.name)}
              disabled={!!share}
              onReorder={(names) => {
                const visible = new Set(
                  lib.tags
                    .slice(0, limitTags ? 6 : undefined)
                    .map((t) => t.name),
                );
                const rest = lib.tags
                  .filter((t) => !visible.has(t.name))
                  .map((t) => t.name);
                api
                  .reorderTags([...names, ...rest])
                  .catch((e) => fail(errorText(e)));
              }}
            >
              {lib.tags
                .slice(0, !share && limitTags ? 6 : undefined)
                .map((t) => (
                  <SortableRow
                    key={t.name}
                    id={t.name}
                    disabled={!!share}
                    label={t.name}
                    className={
                      "navrow tagrow " +
                      (queryHasTag(query, t.name) ? "active" : "")
                    }
                  >
                    {(handle) => (
                      <>
                        {handle}
                        <button
                          className={"main " + chipClass(t.name)}
                          aria-pressed={queryHasTag(query, t.name)}
                          onPointerDown={(e) => startChipPress(t.name, e)}
                          onPointerMove={moveChipPress}
                          onPointerUp={() => endChipPress()}
                          onPointerCancel={cancelChipPress}
                          onContextMenu={(e) => e.preventDefault()}
                          onClick={() => {
                            if (chipHeld.current) {
                              chipHeld.current = false;
                              return;
                            }
                            toggle(t.name);
                          }}
                        >
                          <Mark tag={t} />
                          <small>{counts.get(t.name) ?? 0}</small>
                        </button>
                        {!share && (
                          <button
                            className="edit"
                            aria-label={"Edit " + t.name}
                            onClick={() => editTag(t)}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                      </>
                    )}
                  </SortableRow>
                ))}
            </SortableList>
            {lib.tags.length > 6 && (
              <button className="more" onClick={() => limit(!limitTags)}>
                {limitTags ? <ChevronDown /> : <ChevronUp />}
                {limitTags ? "Show all tags" : "Show fewer"}
              </button>
            )}
          </div>
          <div className="sidebarFoot">
            {profile}
            <button onClick={() => show("account")}>
              <span>
                {user?.username || (share ? "Appearance" : "Guest library")}
              </span>
              <ChevronDown size={16} />
            </button>
          </div>
        </aside>
        <main className="collection">
          <header>
            <div className="row mobile">
              <button aria-label="Open menu" onClick={() => menu(true)}>
                <Menu />
              </button>
              <Brand />
            </div>
            <div className="heading desktop">{titleBlock()}</div>
            {guest && (
              <button className="textBtn quickSignIn" onClick={login}>
                Sign in
              </button>
            )}
            {!share ? (
              <button className="primary" onClick={() => editItem()}>
                <Plus />
                Add link
              </button>
            ) : (
              <span className="row hint">
                <Globe size={17} /> Public
              </span>
            )}
          </header>
          <div className="mobile heading">
            {titleBlock()}
            {profile}
          </div>
          {offline && (
            <p className="hint">
              Offline ·{" "}
              {guest
                ? "Saved on this device"
                : "Browsing your last synced library"}
            </p>
          )}
          <div className="searchbar">
            <div className="field">
              <Search />
              <input
                ref={input}
                value={query}
                aria-label="Filter by keyword or tag"
                onChange={(e) => changeQuery(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="e.g. word or .tag"
                maxLength={512}
              />
              {query ? (
                <button
                  aria-label="Clear filter"
                  onClick={() => changeQuery("")}
                >
                  <X size={18} />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </div>
            {!share && (
              <button
                aria-label={active ? "Manage filter" : "Save filter"}
                className="borderBtn"
                onClick={() => editFilter(active)}
              >
                {active ? <Bookmark fill="currentColor" /> : <BookmarkPlus />}
                <span>{active ? "Manage filter" : "Save filter"}</span>
              </button>
            )}
          </div>
          {(lib.filters.length > 0 || lib.tags.length > 0) && (
            <div className="chipRows">
              {!share && lib.filters.length > 0 && (
                <div
                  className={
                    "tagbarWrap" + (row.mode === "filters" ? "" : " away")
                  }
                  aria-hidden={row.mode !== "filters"}
                >
                  <div
                    className="tagbar"
                    role="toolbar"
                    aria-label="Saved filters"
                  >
                    {lib.filters.map((f) => (
                      <button
                        type="button"
                        key={f.id}
                        className={
                          "tagChip" + (row.activeId === f.id ? " on" : "")
                        }
                        aria-label={"Saved filter " + f.name}
                        aria-pressed={row.activeId === f.id}
                        title={f.name}
                        tabIndex={row.mode === "filters" ? 0 : -1}
                        onClick={() => pickFilter(f)}
                      >
                        <Mark
                          compact
                          named
                          tag={{
                            name: f.name,
                            icon: f.icon,
                            color: f.color,
                          }}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {lib.tags.length > 0 && (
                <div
                  className={
                    "tagbarWrap" + (row.mode === "tags" ? "" : " away")
                  }
                  aria-hidden={row.mode !== "tags"}
                >
                  <div
                    className="tagbar"
                    role="toolbar"
                    aria-label="Tag filters"
                    onPointerDown={keepSearchFocus}
                    onMouseDown={keepSearchFocus}
                    onScroll={cancelChipPress}
                  >
                    {lib.tags.map((t) => {
                      const hits = results.filter((item) =>
                        item.tags.includes(t.name),
                      ).length;
                      return (
                        <button
                          type="button"
                          key={t.name}
                          className={chipClass(
                            t.name,
                            "tagChip" +
                              (!hits && !queryHasTag(query, t.name)
                                ? " dim"
                                : ""),
                          )}
                          aria-label={"Tag filter " + t.name}
                          aria-pressed={queryHasTag(query, t.name)}
                          title={t.name}
                          tabIndex={row.mode === "tags" ? 0 : -1}
                          onPointerDown={(e) => startToolbarPress(t.name, e)}
                          onPointerMove={moveChipPress}
                          onPointerUp={() => endChipPress()}
                          onPointerCancel={cancelChipPress}
                          onContextMenu={(e) => e.preventDefault()}
                          onClick={(e) => {
                            if (e.detail !== 0 && chipHeld.current) {
                              chipHeld.current = false;
                              return;
                            }
                            toggle(t.name);
                          }}
                        >
                          <Mark compact tag={t} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="toolbar">
            <div className="sortMenu">
              <button
                type="button"
                className="row"
                aria-label="Sort items"
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                onClick={() => setSortOpen((open) => !open)}
              >
                {sort}
                {direction && (
                  <span className="sortDir" aria-hidden="true">
                    {direction === "up" ? (
                      <ArrowUp size={14} />
                    ) : (
                      <ArrowDown size={14} />
                    )}
                  </span>
                )}
                <ChevronDown size={17} />
              </button>
              {sortOpen && (
                <ul role="listbox" aria-label="Sort items">
                  {itemSorts.map((value) => {
                    const active = sort === value;
                    const arrow = active ? sortArrow(value, reversed) : null;
                    return (
                      <li key={value}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => chooseSort(value)}
                        >
                          {value}
                          {arrow && (
                            <span className="sortDir" aria-hidden="true">
                              {arrow === "up" ? (
                                <ArrowUp size={14} />
                              ) : (
                                <ArrowDown size={14} />
                              )}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="row">
              <button
                aria-label="Grid view"
                className={grid ? "chosen" : ""}
                onClick={() => chooseView("grid")}
              >
                <Grid2X2 />
              </button>
              <button
                aria-label="List view"
                className={!grid ? "chosen" : ""}
                onClick={() => chooseView("list")}
              >
                <List />
              </button>
            </div>
          </div>
          {!results.length && (
            <div className="empty">
              <Link2 size={40} />
              <h2>
                {filtered ? "No matching items" : "Your library is empty"}
              </h2>
              {filtered ? (
                <>
                  <button className="soft" onClick={() => apply()}>
                    Clear filters
                  </button>
                  <ul className="searchTips">
                    <li>
                      Space means and: <code>.tv .film</code> needs both tags.
                    </li>
                    <li>
                      Use <code>or</code> or <code>|</code> for alternatives:{" "}
                      <code>.film or .tv</code>.
                    </li>
                    {lib.tags.length > 0 && (
                      <li>Long-press a tag chip to add it as an OR option.</li>
                    )}
                    <li>
                      <code>.tag</code> matches a tag. Plain words search any
                      other field.
                    </li>
                  </ul>
                </>
              ) : (
                !share && (
                  <button className="primary" onClick={() => editItem()}>
                    Add your first link
                  </button>
                )
              )}
            </div>
          )}
          <div className={grid ? "cards" : "cards rows"}>
            {results.map((item, index) => {
              const tint = item.tags
                .map((n) => tags.get(n)?.color)
                .find(Boolean);
              return (
                <article
                  key={item.id}
                  id={"card-" + item.id}
                  className={"tile" + (armed === item.id ? " armed" : "")}
                  onPointerDown={(e) => startPress(item, e)}
                  onPointerMove={movePress}
                  onPointerUp={(e) => endPress(item, e)}
                  onPointerCancel={cancelPress}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <div className="face">
                    <Cover
                      item={item}
                      tint={tint}
                      priority={index < (grid ? 3 : 2)}
                    />
                    <div className="copy">
                      <h2>
                        <button className="hit" onClick={() => open(item)}>
                          {item.title}
                        </button>
                      </h2>
                      {item.author && <p>{item.author}</p>}
                      {chips(item)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </main>
        {detail && (
          <Modal
            title={detail.title}
            close={leave}
            detail
            onEscapeKeyDown={(e) => {
              if (!lightbox) return;
              e.preventDefault();
              setLightbox(false);
            }}
          >
            <LazyMotion features={loadMotion}>
              <motion.div
                drag={lightbox ? false : "y"}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.75 }}
                onDragEnd={(_, info) => {
                  if (lightbox) return;
                  if (info.offset.y > 90 || info.velocity.y > 550) leave();
                }}
                className="hero"
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("button")) {
                    heroTap.current = null;
                    return;
                  }
                  heroTap.current = {
                    x: e.clientX,
                    y: e.clientY,
                    t: Date.now(),
                  };
                }}
                onPointerUp={(e) => {
                  const from = heroTap.current;
                  heroTap.current = null;
                  if (!from || lightbox) return;
                  if ((e.target as HTMLElement).closest("button, .chips"))
                    return;
                  const dist = Math.hypot(
                    e.clientX - from.x,
                    e.clientY - from.y,
                  );
                  if (dist >= 10 || Date.now() - from.t > 400) return;
                  const img = (e.currentTarget as HTMLElement).querySelector(
                    ".cover img",
                  );
                  if (img && detail.image) setLightbox(true);
                }}
                onPointerCancel={() => {
                  heroTap.current = null;
                }}
              >
                <Cover
                  priority
                  item={detail}
                  tint={detail.tags
                    .map((n) => tags.get(n)?.color)
                    .find(Boolean)}
                />
                <button
                  className="circle back"
                  aria-label="Back to items"
                  onClick={leave}
                >
                  <ArrowLeft />
                </button>
                <div className="copy">
                  <h2>{detail.title}</h2>
                  {detail.author && <p>{detail.author}</p>}
                </div>
              </motion.div>
            </LazyMotion>
            <div className="body">
              <div className="detailBody">
                <div className="row between">
                  {chips(detail, false)}
                  {!share && (
                    <button
                      aria-label="Edit item"
                      className="square"
                      onClick={() => {
                        history.replaceState(null, "", location.href);
                        view(undefined);
                        editItem(detail);
                      }}
                    >
                      <Pencil size={18} />
                    </button>
                  )}
                </div>
                <p className="desc">{detail.description}</p>
                {detail.date && <p className="itemDate">{detail.date}</p>}
                {detail.recommended && (
                  <p className="itemRecommended">
                    Recommended by {detail.recommended}
                  </p>
                )}
                <h3>
                  Links <small>{detail.links.length}</small>
                </h3>
                {detail.links.map((link, idx) => (
                  <a
                    style={{ animationDelay: `${200 + idx * 40}ms` }}
                    className="link"
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Link2 />
                    <span>{link.name || new URL(link.url).hostname}</span>
                    <ArrowUpRight />
                  </a>
                ))}
              </div>
            </div>
            {lightbox && detail.image && (
              <Lightbox src={detail.image} close={() => setLightbox(false)} />
            )}
          </Modal>
        )}
        {panel && (
          <Modal
            title={
              panel === "login"
                ? "Your account"
                : panel === "account"
                  ? "Settings"
                  : panel === "item"
                    ? editing
                      ? "Edit item"
                      : "Add link"
                    : panel === "tag"
                      ? tag
                        ? "Edit tag"
                        : "New tag"
                      : filter
                        ? "Manage filter"
                        : "Save filter"
            }
            close={close}
          >
            <Suspense fallback={<p role="status">Loading…</p>}>
              {panel === "login" ? (
                offline ? (
                  <p className="hint">Reconnect to sign in.</p>
                ) : state.configured ? (
                  <Account />
                ) : (
                  <p className="hint">
                    Sign-in is unavailable while the database is being
                    connected. The demo keeps changes in this browser.
                  </p>
                )
              ) : panel === "item" ? (
                <ItemForm
                  {...editor}
                  guest={guest}
                  login={login}
                  initialURL={incoming}
                  item={editing}
                />
              ) : panel === "tag" ? (
                <TagForm
                  {...editor}
                  tag={tag}
                  after={(n) => {
                    if (!tag) return;
                    const next = updateTagQuery(query, tag.name, n);
                    search(next);
                    if (!next) select("");
                  }}
                />
              ) : panel === "filter" ? (
                <FilterForm
                  {...editor}
                  guest={guest}
                  login={login}
                  filter={filter}
                  query={query}
                  apply={apply}
                  username={user?.username}
                />
              ) : (
                <div className="settings">
                  <strong>Appearance</strong>
                  <div className="row wrap">
                    {["system", "light", "dark"].map((name, i) => {
                      const Icon = [Monitor, Sun, Moon][i];
                      return (
                        <button
                          key={name}
                          onClick={() => chooseTheme(name)}
                          className={theme === name ? "chosen soft" : "soft"}
                        >
                          <Icon size={18} />
                          {name}
                          {theme === name && <Check size={14} />}
                        </button>
                      );
                    })}
                  </div>
                  {guest && (
                    <>
                      <p className="hint">
                        You’re browsing a sample library. Guest changes stay on
                        this device.
                      </p>
                      <button className="primary" onClick={login}>
                        Sign in or create account
                      </button>
                    </>
                  )}
                  {user && (
                    <>
                      <UsernameField
                        username={user.username || ""}
                        save={renameUsername}
                      />
                      <p className="row">
                        <Lock size={16} />
                        {user.email}
                      </p>
                      <ApiTokens />
                      <button
                        className="soft"
                        onClick={() =>
                          logout().catch((e) => fail(errorText(e)))
                        }
                      >
                        Sign out
                      </button>
                    </>
                  )}
                </div>
              )}
            </Suspense>
          </Modal>
        )}
        {error && (
          <button className="toast" role="status" onClick={() => fail("")}>
            {error}
            <X size={18} />
          </button>
        )}
      </div>
    </MotionConfig>
  );
}
