import { useState, useRef } from "react";
import {
  Bookmark,
  Check,
  Plus,
  X,
  Globe,
  Copy,
  Trash2,
  ArrowRight,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  iconNames,
  itemDate,
  normalizeTag,
  changeTag,
  deleteTag,
  librarySchema,
  withItem,
  type Library,
  type Tag,
  type Item,
  type Saved,
} from "../lib/model";
import { icons, Mark, Cover, errorText } from "./ui";
import { request } from "./storage";
type Editor = {
  lib: Library;
  save: (lib: Library) => Promise<void>;
  close: () => void;
};
function Failure({ message }: { message: string }) {
  return message ? <p role="alert">{message}</p> : null;
}
export function Account({
  start = false,
  landing = false,
}: {
  start?: boolean;
  landing?: boolean;
}) {
  const [visible, reveal] = useState(false);
  const [signUp, toggle] = useState(start),
    [error, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        wait(true);
        set("");
        try {
          await request(
            "auth/" + (signUp ? "sign-up" : "sign-in") + "/email",
            "POST",
            fields,
          );
          const session = await request("auth/get-session");
          if (!session?.user)
            throw Error(
              "No active session. Check that cookies are enabled and sign in again.",
            );
          sessionStorage.removeItem("demo");
          localStorage.setItem("linklist-auth", String(Date.now()));
          location.reload();
        } catch (err) {
          set(errorText(err));
          wait(false);
        }
      }}
    >
      {landing ? (
        <div className="authTitle">
          <h1>{signUp ? "Create account" : "Sign in"}</h1>
          <p>
            {signUp
              ? "Start a private library for your links."
              : "Access your library across devices."}
          </p>
        </div>
      ) : (
        <p className="hint">
          Your account has its own private library. Demo items stay on this
          device.
        </p>
      )}
      {signUp && (
        <label>
          Name
          <input name="name" autoComplete="name" required maxLength={70} />
        </label>
      )}
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <span className="passwordField">
          <input
            type={visible ? "text" : "password"}
            maxLength={128}
            name="password"
            autoComplete={signUp ? "new-password" : "current-password"}
            minLength={8}
            required
            placeholder={
              signUp ? "At least 8 characters" : "Enter your password"
            }
          />
        </span>
      </label>
      <button
        type="button"
        className="togglePassword"
        aria-pressed={visible}
        onClick={() => reveal(!visible)}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        {visible ? "Hide password" : "Show password"}
      </button>
      <Failure message={error} />
      <button className="primary" disabled={busy}>
        {signUp ? "Create account" : "Sign in"}
        <ArrowRight size={17} />
      </button>
      <button
        type="button"
        className="textBtn"
        disabled={busy}
        onClick={() => {
          reveal(false);
          toggle(!signUp);
          set("");
        }}
      >
        <span className="hint">
          {signUp ? "Already registered?" : "New to Linklist?"}
        </span>{" "}
        {signUp ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}
export function TagForm({
  lib,
  save,
  close,
  tag,
  after,
}: { tag?: Tag; after: (name?: string) => void } & Editor) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, set] = useState(tag?.name ?? ""),
    [color, paint] = useState(tag?.color),
    [icon, pick] = useState(tag?.icon),
    [error, fail] = useState("");
  async function commit(next: Library, value?: string) {
    setSaving(true);
    try {
      await save(next);
      after(value);
      close();
    } catch (err) {
      fail(errorText(err));
      setSaving(false);
    }
  }
  if (tag && confirming) {
    const { library, items, filters, removed, links } = deleteTag(
      lib,
      tag.name,
    );
    return (
      <div className="settings">
        <div role="alert" className="tagImpact">
          <h3>Delete “{tag.name}”?</h3>
          <p>
            This removes the tag from {items} {items === 1 ? "item" : "items"}{" "}
            and {filters} saved {filters === 1 ? "filter" : "filters"}. All
            items will stay in your library.
          </p>
          {removed > 0 && (
            <p>
              {removed}{" "}
              {removed === 1
                ? "filter will be empty and will be deleted."
                : "filters will be empty and will be deleted."}
            </p>
          )}
          {links > 0 && (
            <p>
              {links} public{" "}
              {links === 1
                ? "link will stop working."
                : "links will stop working."}{" "}
              You can share the remaining filters again after reviewing them.
            </p>
          )}
        </div>
        <Failure message={error} />
        <div className="row between wrap">
          <button
            type="button"
            className="soft"
            autoFocus
            disabled={saving}
            onClick={() => {
              fail("");
              setConfirming(false);
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="danger"
            disabled={saving}
            onClick={() => commit(library)}
          >
            <Trash2 size={17} />
            {saving ? "Deleting…" : "Delete tag"}
          </button>
        </div>
      </div>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const value = normalizeTag(name);
        if (
          !value ||
          lib.tags.some((t) => t.name === value && t.name !== tag?.name)
        )
          return fail("Use a unique tag name.");
        await commit(
          changeTag(lib, { name: value, color, icon }, tag?.name),
          value,
        );
      }}
    >
      <label>
        Tag name
        <input
          value={name}
          onChange={(e) => set(e.target.value)}
          maxLength={48}
          required
          placeholder="music"
        />
      </label>
      <div className="row between">
        <strong>Card preview</strong>
        <span className="pill">
          <Mark
            compact
            tag={{ name: normalizeTag(name) || "tag", color, icon }}
          />
        </span>
      </div>
      <div className="row wrap">
        <button type="button" className="soft" onClick={() => paint(undefined)}>
          Default color
        </button>
        {["#b194ff", "#ff7b71", "#ffc05c", "#63de86", "#52caff", "#ff9cce"].map(
          (c) => (
            <button
              type="button"
              key={c}
              aria-label={c}
              className="swatch"
              style={{ background: c }}
              onClick={() => paint(c)}
            >
              {color === c && <Check size={16} />}
            </button>
          ),
        )}
        <input
          aria-label="Custom color"
          type="color"
          value={color || "#9681ff"}
          onChange={(e) => paint(e.target.value)}
        />
      </div>
      <div className="row between">
        <strong>Icon</strong>
        <button
          className="textBtn"
          type="button"
          onClick={() => pick(undefined)}
        >
          Use name only
        </button>
      </div>
      <div className="glyphs">
        {iconNames.map((n) => {
          const Glyph = icons[n];
          return (
            <button
              key={n}
              type="button"
              aria-label={n}
              title={n}
              className={icon === n ? "chosen" : ""}
              onClick={() => pick(n)}
            >
              <Glyph size={20} />
            </button>
          );
        })}
      </div>
      <Failure message={error} />
      <div className="row between wrap">
        {tag && (
          <button
            type="button"
            className="danger"
            disabled={saving}
            onClick={() => {
              fail("");
              setConfirming(true);
            }}
          >
            <Trash2 size={17} />
            Delete tag
          </button>
        )}
        <button className={"primary" + (tag ? "" : " grow")} disabled={saving}>
          Save tag
        </button>
      </div>
    </form>
  );
}
export function FilterForm({
  lib,
  save,
  close,
  filter,
  query,
  guest,
  login,
  apply,
}: Editor & {
  filter?: Saved;
  query: string;
  guest: boolean;
  login: () => void;
  apply: (f?: Saved) => void;
}) {
  const [name, set] = useState(filter?.name || ""),
    [value, type] = useState(filter?.query ?? query),
    [token, publish] = useState(filter?.token ?? null),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  const [current, update] = useState(filter);
  const link = current?.token
    ? location.origin + "/share/" + current.token
    : "";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!value.trim() || !name.trim())
          return fail("Enter a name and a filter.");
        const f = {
          id: current?.id || crypto.randomUUID(),
          name: name.trim(),
          query: value.trim(),
          token,
        };
        try {
          await save({
            ...lib,
            filters: [f, ...lib.filters.filter((x) => x.id !== f.id)],
          });
          apply(f);
          update(f);
          fail("");
          if (!token) close();
        } catch (err) {
          fail(errorText(err));
        }
      }}
    >
      <label>
        Name
        <input
          value={name}
          required
          maxLength={64}
          placeholder="Shoegaze CDs"
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label>
        Filter
        <input
          value={value}
          required
          maxLength={512}
          placeholder="soft cult .music .cd"
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {guest ? (
        <button type="button" className="textBtn" onClick={login}>
          Sign in to share public filters
        </button>
      ) : (
        <>
          <label className="row">
            <input
              type="checkbox"
              checked={!!token}
              onChange={(e) =>
                publish(e.target.checked ? crypto.randomUUID() : null)
              }
            />
            <Globe size={17} /> Public link
          </label>
          <p className="hint">
            {token
              ? "Anyone with this link can see all current and future matches, including their descriptions and links."
              : "Private. Only you can access this filter."}
          </p>
          {link && token === current?.token && (
            <div className="row">
              <input
                aria-label="Public URL"
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                className="soft"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    copy(true);
                  } catch {
                    fail("Select and copy the URL above.");
                  }
                }}
              >
                <Copy size={16} />
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          )}
        </>
      )}
      <Failure message={error} />
      <div className="row between">
        {current && (
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (confirm("Delete this filter and disable its link?"))
                try {
                  await save({
                    ...lib,
                    filters: lib.filters.filter((f) => f.id !== current.id),
                  });
                  apply();
                  close();
                } catch (err) {
                  fail(errorText(err));
                }
            }}
          >
            <Trash2 size={17} />
            Delete
          </button>
        )}
        <button className="primary">
          <Bookmark size={16} />
          {token && !link ? "Save and share" : "Save filter"}
        </button>
      </div>
    </form>
  );
}
function parseTags(text: string) {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map(normalizeTag)
        .filter(Boolean),
    ),
  ];
}
function fresh(url: string): Item {
  return {
    id: crypto.randomUUID(),
    title: "",
    image: "",
    author: "",
    score: null,
    description: "",
    tags: [],
    links: [{ name: "", url }],
    added: Date.now(),
  };
}
export function ItemForm({
  lib,
  save,
  close,
  item,
  initialURL,
  guest,
  login,
}: Editor & {
  item?: Item;
  initialURL: string;
  guest: boolean;
  login: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [draft, set] = useState(() => item ?? fresh(initialURL)),
    [expanded, show] = useState(!!item),
    [notice, inform] = useState(""),
    [reading, setReading] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [tagText, tags] = useState(draft.tags.join(", "));
  const patch = (p: Partial<Item>) => set((prev) => ({ ...prev, ...p }));
  function link(i: number, v: Partial<Item["links"][number]>) {
    patch({ links: draft.links.map((l, j) => (i === j ? { ...l, ...v } : l)) });
  }
  async function importDetails() {
    fail("");
    inform("");
    setReading(true);
    try {
      const data = await request("import", "POST", { url: draft.links[0].url });
      set((prev) => ({
        ...prev,
        title: prev.title || data.title,
        author: prev.author || data.author,
        description: prev.description || data.description,
        image: prev.image || data.image,
        score: prev.score ?? data.score,
        date: prev.date || data.date,
      }));
      tags((prev) =>
        parseTags([prev, ...data.tags].join(", "))
          .slice(0, 30)
          .join(", "),
      );
      inform(
        [
          data.source && "Metadata from " + data.source + ".",
          expanded &&
            "Kept your entries and merged tags. Review before saving.",
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (err) {
      fail(errorText(err));
    } finally {
      show(true);
      setReading(false);
    }
  }
  async function submit() {
    if (busy || reading) return;
    if (!expanded) {
      if (guest) show(true);
      else await importDetails();
      return;
    }
    fail("");
    wait(true);
    try {
      if (draft.date && !itemDate.safeParse(draft.date).success)
        throw Error("Enter a valid date as YYYY, YYYY-MM or YYYY-MM-DD.");
      const entry = {
        ...draft,
        title: draft.title.trim(),
        tags: parseTags(tagText),
      };
      const next = withItem(lib, entry);
      if (!librarySchema.safeParse(next).success)
        throw Error(
          "Check the URLs, title and tags. Use web links and at most 30 tags.",
        );
      await save(next);
      close();
    } catch (err) {
      show(true);
      fail(errorText(err));
      form.current?.scrollIntoView({ block: "start" });
    } finally {
      wait(false);
    }
  }
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label>
        Link
        <input
          type="url"
          required
          pattern="https?://.+"
          readOnly={reading}
          placeholder="https://…"
          value={draft.links[0].url}
          onChange={(e) => link(0, { url: e.target.value })}
        />
      </label>
      {!expanded && guest && (
        <p className="hint">
          This collection lives in this browser.{" "}
          <button
            className="textBtn"
            type="button"
            onClick={() => {
              sessionStorage.setItem("incoming", draft.links[0].url);
              login();
            }}
          >
            Sign in
          </button>{" "}
          to fetch page details and sync your library.
        </p>
      )}
      {expanded && !guest && (
        <button
          type="button"
          className="soft"
          disabled={busy || reading || !draft.links[0].url}
          onClick={importDetails}
        >
          {reading ? "Reading page…" : "Fill missing details"}
        </button>
      )}
      {notice && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}
      <Failure message={error} />
      {!expanded ? (
        <>
          {!guest && (
            <button className="primary" disabled={reading}>
              {reading ? "Reading page…" : "Import details"}
            </button>
          )}
          <button
            type="button"
            disabled={reading}
            className={guest ? "primary" : "soft"}
            onClick={() => show(true)}
          >
            Enter details manually
          </button>
        </>
      ) : (
        <>
          <label>
            Link label
            <input
              value={draft.links[0].name}
              maxLength={100}
              placeholder="e.g. Spotify"
              onChange={(e) => link(0, { name: e.target.value })}
            />
          </label>
          <label>
            Title
            <input
              required
              value={draft.title}
              maxLength={256}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>
          <div className="row">
            <label className="grow">
              Author, artist or director
              <input
                value={draft.author}
                maxLength={180}
                onChange={(e) => patch({ author: e.target.value })}
              />
            </label>
            <label>
              Score (0–100)
              <input
                type="number"
                min={0}
                max={100}
                value={draft.score ?? ""}
                onChange={(e) =>
                  patch({
                    score:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </label>
          </div>
          <label>
            Date
            <input
              placeholder="YYYY, YYYY-MM or YYYY-MM-DD"
              maxLength={10}
              value={draft.date ?? ""}
              onChange={(e) => patch({ date: e.target.value || undefined })}
            />
          </label>
          <label>
            Tags
            <input
              value={tagText}
              placeholder="music, cd"
              list="tagNames"
              onChange={(e) => tags(e.target.value)}
            />
          </label>
          <datalist id="tagNames">
            {lib.tags.map((t) => (
              <option key={t.name}>{t.name}</option>
            ))}
          </datalist>
          <div className="row wrap">
            {lib.tags.map((t) => (
              <button
                type="button"
                key={t.name}
                className="soft"
                onClick={() => tags(tagText ? tagText + ", " + t.name : t.name)}
              >
                <Mark tag={t} />
              </button>
            ))}
          </div>
          <div className="row">
            <div className="thumb">
              <Cover item={draft} />
            </div>
            <label className="grow">
              Cover URL
              <input
                value={draft.image}
                placeholder="https://…"
                onChange={(e) => patch({ image: e.target.value })}
              />
            </label>
          </div>
          <label>
            Description
            <textarea
              value={draft.description}
              rows={3}
              maxLength={4000}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </label>
          {draft.links.slice(1).map((l, i) => (
            <div key={i} className="row">
              <input
                aria-label="Label"
                placeholder="Label"
                value={l.name}
                onChange={(e) => link(i + 1, { name: e.target.value })}
              />
              <input
                aria-label="URL"
                type="url"
                required
                placeholder="https://…"
                value={l.url}
                onChange={(e) => link(i + 1, { url: e.target.value })}
              />
              <button
                type="button"
                aria-label="Remove link"
                onClick={() =>
                  patch({
                    links: draft.links.filter((_, idx) => idx !== i + 1),
                  })
                }
              >
                <X size={18} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="soft"
            onClick={() =>
              patch({ links: [...draft.links, { name: "", url: "" }] })
            }
          >
            <Plus size={16} />
            Another link
          </button>
          <button className="primary" disabled={busy || reading}>
            {item ? "Save changes" : "Save item"}
          </button>
          {item && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (confirm("Delete this item?"))
                  try {
                    await save({
                      ...lib,
                      items: lib.items.filter((i) => i.id !== item.id),
                    });
                    close();
                  } catch (err) {
                    fail(errorText(err));
                  }
              }}
            >
              Delete item
            </button>
          )}
        </>
      )}
    </form>
  );
}
