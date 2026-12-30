"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { motion, MotionConfig } from "motion/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  Globe,
  Grid2X2,
  Heart,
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
import { match, type Item, type Saved, type Tag } from "../lib/model";
import { useLibrary } from "./storage";
import { Brand, Cover, Mark, Meter, Modal, errorText } from "./ui";
import { Account, FilterForm, TagForm, ItemForm } from "./forms";

type Panel = "account" | "login" | "item" | "filter" | "tag";
export default function Library({ share }: { share?: string }) {
  const { state, save, logout, offline, busy, failure } = useLibrary(share);
  const [query, search] = useState(""),
    [favorites, fav] = useState(false),
    [selected, select] = useState(""),
    [limitTags, limit] = useState(true);
  const [detail, view] = useState<Item>(),
    [editing, edit] = useState<Item>(),
    [tag, tagEdit] = useState<Tag>(),
    [filter, filterEdit] = useState<Saved>();
  const [panel, show] = useState<Panel>(),
    [drawer, menu] = useState(false),
    [grid, tiles] = useState(true),
    [sort, order] = useState("Recently added");
  const [theme, paint] = useState("system"),
    [error, fail] = useState("");
  const [demo, setDemo] = useState(false);
  const [incoming, setIncoming] = useState("");
  useEffect(() => {
    if (share || !state) return;
    setDemo(sessionStorage.getItem("demo") === "1");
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
  const held = useRef(false);
  function startHold(name: string) {
    held.current = false;
    clearTimeout(hold.current);
    hold.current = setTimeout(() => {
      held.current = true;
      fail("." + name);
    }, 500);
  }
  function endHold() {
    clearTimeout(hold.current);
    if (held.current) setTimeout(() => fail(""), 1200);
  }
  const chooseTheme = (t: string) => {
    paint(t);
    document.documentElement.dataset.theme = t;
    localStorage.setItem("theme", t);
  };
  useEffect(() => {
    chooseTheme(localStorage.getItem("theme") || "system");
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") menu(false);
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
  function transition(item?: Item) {
    const change = () => flushSync(() => view(item));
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
  if (failure || !state)
    return (
      <main className="loading">
        <Brand />
        {failure ? (
          <>
            <p>{failure}</p>
            <a className="primary" href="/">
              Go to library
            </a>
          </>
        ) : (
          <span className="loader" />
        )}
      </main>
    );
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
  const results = lib.items.filter(
    (item) => (!favorites || item.favorite) && match(item, query),
  );
  results.sort((a, b) =>
    sort === "Title"
      ? a.title.localeCompare(b.title)
      : sort === "Highest score"
        ? (b.score ?? -1) - (a.score ?? -1)
        : sort === "Newest date"
          ? (b.date ?? "").localeCompare(a.date ?? "")
          : b.added - a.added,
  );
  const heading =
    state.sharedName || active?.name || (favorites ? "Favorites" : "All items");
  function apply(f?: Saved) {
    select(f?.id || "");
    search(f?.query || "");
    fav(f?.favorites ?? false);
    menu(false);
    window.scrollTo(0, 0);
  }
  function changeQuery(value: string) {
    search(value);
    select("");
    window.scrollTo(0, 0);
  }
  function toggle(name: string) {
    menu(false);
    const term = "." + name;
    const words = query.split(/\s+/).filter(Boolean);
    changeQuery(
      (words.some((w) => w.toLowerCase() === term)
        ? words.filter((w) => w.toLowerCase() !== term)
        : [...words, term]
      ).join(" "),
    );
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
  async function heart(item: Item) {
    const next = { ...item, favorite: !item.favorite };
    try {
      await save({
        ...lib,
        items: lib.items.map((i) => (i.id === item.id ? next : i)),
      });
      if (detail) view(next);
    } catch (e) {
      fail(errorText(e));
    }
  }
  function open(item: Item) {
    history.pushState({ detail: item.id }, "", location.href);
    transition(item);
  }
  const leave = () => {
    if (history.state?.detail) history.back();
    else transition();
  };
  function favorite(item: Item) {
    return (
      !share && (
        <button
          aria-label={item.favorite ? "Remove favorite" : "Add favorite"}
          className="circle like"
          disabled={busy}
          onClick={() => heart(item)}
        >
          <Heart fill={item.favorite ? "currentColor" : "none"} />
        </button>
      )
    );
  }
  function chips(item: Item, compact = true) {
    return (
      <div className="chips">
        {item.tags.map((n) => (
          <button
            type="button"
            className={compact ? "pill" : "soft"}
            aria-label={"Filter by " + n}
            key={n}
            title={n}
            onPointerDown={() => startHold(n)}
            onPointerUp={endHold}
            onPointerCancel={endHold}
            onPointerLeave={endHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (held.current) {
                held.current = false;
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
  const editor = { lib, save, close };
  const profile = (
    <button
      className="avatar"
      aria-label="Account and appearance"
      onClick={() => show("account")}
    >
      {user ? user.name.slice(0, 2).toUpperCase() : <UserRound size={19} />}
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
            <a href="/">
              <Brand />
            </a>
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
              className={"nav " + (!favorites && !selected ? "active" : "")}
              onClick={() => apply()}
            >
              <Grid2X2 />
              {share ? "Shared items" : "All items"}
            </button>
            {!share && (
              <>
                <button
                  className={"nav " + (favorites && !selected ? "active" : "")}
                  onClick={() => {
                    apply();
                    fav(true);
                  }}
                >
                  <Heart />
                  Favorites
                </button>
                <div className="caption">
                  Saved filters
                  <button aria-label="New filter" onClick={() => editFilter()}>
                    <Plus />
                  </button>
                </div>
                {lib.filters.map((f) => (
                  <div
                    key={f.id}
                    className={"navrow " + (selected === f.id ? "active" : "")}
                  >
                    <button onClick={() => apply(f)}>
                      <Bookmark />
                      <span>{f.name}</span>
                      {f.token && <Globe size={15} />}
                    </button>
                    <button
                      aria-label={"Manage " + f.name}
                      onClick={() => editFilter(f)}
                    >
                      <Ellipsis size={17} />
                    </button>
                  </div>
                ))}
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
            {lib.tags.slice(0, limitTags ? 6 : undefined).map((t) => (
              <div
                key={t.name}
                className={
                  "navrow tagrow " +
                  (query
                    .toLowerCase()
                    .split(/\s+/)
                    .includes("." + t.name)
                    ? "active"
                    : "")
                }
              >
                <button onClick={() => toggle(t.name)}>
                  <Mark tag={t} />
                  <small>{counts.get(t.name) ?? 0}</small>
                </button>
                {!share && (
                  <button
                    aria-label={"Edit " + t.name}
                    onClick={() => editTag(t)}
                  >
                    <Pencil size={14} />
                  </button>
                )}
              </div>
            ))}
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
                {user?.name || (share ? "Appearance" : "Guest library")}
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
            <div className="heading desktop">
              <h1>{heading}</h1>
              <span>{results.length}</span>
            </div>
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
            <h1>{heading}</h1>
            <span>{results.length}</span>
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
                placeholder="Filter by keyword or .tag"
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
          <div className="toolbar">
            <label className="row">
              {sort}
              <ChevronDown size={17} />
              <select
                aria-label="Sort items"
                value={sort}
                onChange={(e) => order(e.target.value)}
              >
                {[
                  "Recently added",
                  "Newest date",
                  "Title",
                  "Highest score",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <button
                aria-label="Grid view"
                className={grid ? "chosen" : ""}
                onClick={() => tiles(true)}
              >
                <Grid2X2 />
              </button>
              <button
                aria-label="List view"
                className={!grid ? "chosen" : ""}
                onClick={() => tiles(false)}
              >
                <List />
              </button>
            </div>
          </div>
          {!results.length && (
            <div className="empty">
              <Link2 size={40} />
              <h2>
                {query || favorites
                  ? "No matching items"
                  : "Your library is empty"}
              </h2>
              {query || favorites ? (
                <button className="soft" onClick={() => apply()}>
                  Clear filters
                </button>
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
            {results.map((item) => (
              <motion.article
                key={item.id}
                id={"card-" + item.id}
                whileTap={{ scale: 0.976 }}
                className="tile"
              >
                <div className="face">
                  <Cover item={item} />
                  <div className="copy">
                    <h2>
                      <button className="hit" onClick={() => open(item)}>
                        {item.title}
                      </button>
                    </h2>
                    {(item.author || item.date) && (
                      <p>
                        {[item.author, item.date?.slice(0, 4)]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    {chips(item)}
                  </div>
                  {favorite(item)}
                </div>
                <Meter score={item.score} />
              </motion.article>
            ))}
          </div>
        </main>
        {detail && (
          <Modal title={detail.title} close={leave} detail>
            <motion.div
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.75 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 550) leave();
              }}
              className="hero"
            >
              <Cover item={detail} />
              <button
                className="circle back"
                aria-label="Back to items"
                onClick={leave}
              >
                <ArrowLeft />
              </button>
              {favorite(detail)}
              <div className="copy">
                <h2>{detail.title}</h2>
                <p>
                  {detail.author}
                  {detail.author && detail.date && " · "}
                  {detail.date && (
                    <time dateTime={detail.date}>{detail.date}</time>
                  )}
                </p>
              </div>
            </motion.div>
            <div className="body">
              {detail.score !== null && (
                <div className="row rating">
                  <Meter score={detail.score} />
                  <b>{detail.score}</b>
                </div>
              )}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.3 }}
              >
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
                <h3>
                  Links <small>{detail.links.length}</small>
                </h3>
                {detail.links.map((link, idx) => (
                  <motion.a
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 + 0.04 * idx }}
                    className="link"
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Link2 />
                    <span>{link.name || new URL(link.url).hostname}</span>
                    <ArrowUpRight />
                  </motion.a>
                ))}
              </motion.div>
            </div>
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
            {panel === "login" ? (
              offline ? (
                <p className="hint">Reconnect to sign in.</p>
              ) : state.configured ? (
                <Account />
              ) : (
                <p className="hint">
                  Sign-in is unavailable while the database is being connected.
                  The demo keeps changes in this browser.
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
                  if (tag)
                    search(
                      query
                        .split(/(\s+)/)
                        .map((w) =>
                          w.toLowerCase() === "." + tag.name ? "." + n : w,
                        )
                        .join(""),
                    );
                }}
              />
            ) : panel === "filter" ? (
              <FilterForm
                {...editor}
                guest={guest}
                login={login}
                filter={filter}
                favorites={favorites}
                query={query}
                apply={apply}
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
                    <p className="row">
                      <Lock size={16} />
                      {user.email}
                    </p>
                    <button
                      className="soft"
                      onClick={() => logout().catch((e) => fail(errorText(e)))}
                    >
                      Sign out
                    </button>
                  </>
                )}
              </div>
            )}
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
