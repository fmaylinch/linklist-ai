import { useEffect, useState, useRef, type CSSProperties } from "react";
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
  KeyRound,
} from "lucide-react";
import {
  itemDate,
  isTagQuery,
  normalizeTag,
  parseTags,
  toggleTagText,
  deleteTag,
  itemSchema,
  type Library,
  type Tag,
  type Item,
  type Saved,
} from "../lib/model";
import { IconPicker } from "./icon-picker";
import { Mark, Cover, errorText } from "./ui";
import { request, type LibraryAPI } from "./storage";
type Editor = {
  lib: Library;
  api: LibraryAPI;
  close: () => void;
};
function Failure({ message }: { message: string }) {
  return message ? <p role="alert">{message}</p> : null;
}
function ColorPicker({
  color,
  paint,
}: {
  color?: string;
  paint: (value?: string) => void;
}) {
  return (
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
  );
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
          {signUp ? "Already registered?" : "New to MayLinks?"}
        </span>{" "}
        {signUp ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}
type ApiTokenRow = {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
};

function formatWhen(ms: number) {
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function DisplayName({
  name,
  save,
}: {
  name: string;
  save: (name: string) => Promise<void>;
}) {
  const [value, setValue] = useState(name);
  const [message, setMessage] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  return (
    <form
      className="nameForm"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = value.trim();
        if (!next || next.length > 60) {
          setMessage("");
          fail("Enter a name of 1 to 60 characters.");
          return;
        }
        wait(true);
        fail("");
        setMessage("");
        try {
          const result = await request("account", "POST", { name: next });
          await save(result.name);
          setValue(result.name);
          setMessage("Name saved.");
        } catch (err) {
          fail(errorText(err));
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Name
        <input
          name="name"
          autoComplete="name"
          maxLength={60}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <Failure message={error} />
      {message && <p role="status">{message}</p>}
      <button className="soft" disabled={busy}>
        Save
      </button>
    </form>
  );
}
export function UsernameField({
  username,
  save,
}: {
  username: string;
  save: (username: string) => Promise<void>;
}) {
  const [value, setValue] = useState(username);
  const [message, setMessage] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const next = value.trim().toLowerCase();
    if (!next || next === username) {
      fail("");
      setMessage("");
      return;
    }
    const timer = setTimeout(() => {
      fetch("/api/username?username=" + encodeURIComponent(next), {
        cache: "no-store",
      })
        .then((res) => res.json())
        .then((body) => {
          if (body.available) {
            fail("");
            setMessage("Username available.");
          } else {
            setMessage("");
            fail(body.message || "That username is taken.");
          }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [value, username]);
  return (
    <form
      className="nameForm"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = value.trim().toLowerCase();
        wait(true);
        fail("");
        setMessage("");
        try {
          const result = await request("account", "POST", { username: next });
          await save(result.username);
          setValue(result.username);
          setMessage("Username saved.");
        } catch (err) {
          fail(errorText(err));
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Username
        <input
          name="username"
          autoComplete="username"
          maxLength={30}
          value={value}
          spellCheck={false}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
        />
      </label>
      <p className="hint">
        Public profile: /u/{value.trim().toLowerCase() || username}
      </p>
      <Failure message={error} />
      {message && <p role="status">{message}</p>}
      <button className="soft" disabled={busy}>
        Save username
      </button>
    </form>
  );
}
export function ApiTokens() {
  const [tokens, setTokens] = useState<ApiTokenRow[]>([]);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  async function refresh() {
    const data = await request("tokens");
    setTokens(data.tokens);
  }
  useEffect(() => {
    void refresh().catch((err) => fail(errorText(err)));
  }, []);
  return (
    <div className="tokenPanel">
      <strong className="row">
        <KeyRound size={16} />
        API tokens
      </strong>
      <p className="hint">
        Use a bearer token in scripts. The full value is shown only once when
        you create it.
      </p>
      {secret && (
        <div className="tokenSecret" role="status">
          <label>
            Copy this token now
            <input readOnly value={secret} onFocus={(e) => e.target.select()} />
          </label>
          <button
            type="button"
            className="soft"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(secret);
              } catch {
                fail("Select and copy the token above.");
              }
            }}
          >
            <Copy size={16} />
            Copy
          </button>
        </div>
      )}
      <form
        className="row wrap"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return fail("Enter a name for this token.");
          wait(true);
          fail("");
          try {
            const created = await request("tokens", "POST", {
              name: name.trim(),
            });
            setSecret(created.token);
            setName("");
            await refresh();
          } catch (err) {
            fail(errorText(err));
          } finally {
            wait(false);
          }
        }}
      >
        <input
          value={name}
          maxLength={64}
          placeholder="Laptop scripts"
          aria-label="Token name"
          onChange={(e) => setName(e.target.value)}
        />
        <button className="soft" disabled={busy}>
          Generate token
        </button>
      </form>
      <Failure message={error} />
      {tokens.length > 0 && (
        <ul className="tokenList">
          {tokens.map((token) => (
            <li key={token.id} className="row between wrap">
              <div>
                <strong>{token.name}</strong>
                <p className="hint">
                  Created {formatWhen(token.createdAt)}
                  {token.lastUsedAt
                    ? ` · Last used ${formatWhen(token.lastUsedAt)}`
                    : " · Never used"}
                </p>
              </div>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={async () => {
                  if (!confirm("Revoke this token?")) return;
                  wait(true);
                  fail("");
                  try {
                    await request("tokens", "DELETE", { id: token.id });
                    if (secret) setSecret("");
                    await refresh();
                  } catch (err) {
                    fail(errorText(err));
                  } finally {
                    wait(false);
                  }
                }}
              >
                <Trash2 size={16} />
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TagForm({
  lib,
  api,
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
  async function commit(run: () => Promise<void>, value?: string) {
    setSaving(true);
    try {
      await run();
      after(value);
      close();
    } catch (err) {
      fail(errorText(err));
      setSaving(false);
    }
  }
  if (tag && confirming) {
    const { items, filters, removed, links } = deleteTag(lib, tag.name);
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
            onClick={() => commit(() => api.deleteTag(tag.name))}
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
        const next = { name: value, color, icon };
        await commit(() => api.upsertTag(next, tag?.name), value);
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
      <ColorPicker color={color} paint={paint} />
      <IconPicker icon={icon} pick={pick} />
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
  api,
  close,
  filter,
  query,
  guest,
  login,
  apply,
  username,
}: Editor & {
  filter?: Saved;
  query: string;
  guest: boolean;
  login: () => void;
  apply: (f?: Saved) => void;
  username?: string;
}) {
  const [name, set] = useState(filter?.name || ""),
    [value, type] = useState(filter?.query ?? query),
    [token, publish] = useState(filter?.token ?? null),
    [slug, setSlug] = useState(filter?.slug ?? ""),
    [color, paint] = useState(filter?.color),
    [icon, pick] = useState(filter?.icon),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  const [current, update] = useState(filter);
  const invalid = !!value.trim() && !isTagQuery(value);
  const link =
    current?.token && username && current.slug
      ? location.origin + "/u/" + username + "/" + current.slug
      : current?.token
        ? location.origin + "/share/" + current.token
        : "";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!value.trim() || !name.trim())
          return fail("Enter a name and a filter.");
        if (!isTagQuery(value))
          return fail("Saved filters support tags only.");
        const f = {
          id: current?.id || crypto.randomUUID(),
          name: name.trim(),
          query: value.trim(),
          token,
          ...(slug.trim() ? { slug: slug.trim().toLowerCase() } : {}),
          ...(icon ? { icon } : {}),
          ...(color ? { color } : {}),
        };
        try {
          const saved = await api.upsertFilter(f);
          apply(saved);
          update(saved);
          if (saved.slug) setSlug(saved.slug);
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
          placeholder=".music .cd or .tv"
          aria-invalid={invalid || undefined}
          aria-describedby={!isTagQuery(value) ? "filter-query-hint" : undefined}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {!isTagQuery(value) && (
        <p
          id="filter-query-hint"
          className={invalid ? "hint invalid" : "hint"}
        >
          Saved filters support tags only. Use .tag terms, | or or.
        </p>
      )}
      <div className="row between">
        <strong>Preview</strong>
        <span className="pill">
          <Mark
            compact
            named
            tag={{ name: name.trim() || "Filter", color, icon }}
          />
        </span>
      </div>
      <ColorPicker color={color} paint={paint} />
      <IconPicker icon={icon} pick={pick} />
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
              disabled={!isTagQuery(value)}
              onChange={(e) =>
                publish(e.target.checked ? crypto.randomUUID() : null)
              }
            />
            <Globe size={17} /> Public link
          </label>
          {isTagQuery(value) && (
            <p className="hint">
              {token
                ? "Anyone with this link can see all current and future matches, including their descriptions and links."
                : "Private. Only you can access this filter."}
            </p>
          )}
          {link && token === current?.token && (
            <>
            <label>
              Link slug
              <input
                aria-label="Link slug"
                value={slug}
                maxLength={60}
                spellCheck={false}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
              />
            </label>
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
            </>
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
                  await api.deleteFilter(current.id);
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
        <button className="primary" disabled={!isTagQuery(value)}>
          <Bookmark size={16} />
          {token && !link ? "Save and share" : "Save filter"}
        </button>
      </div>
    </form>
  );
}
function fresh(url: string): Item {
  return {
    id: crypto.randomUUID(),
    title: "",
    image: "",
    author: "",
    description: "",
    recommended: "",
    tags: [],
    links: [{ name: "", url }],
    added: Date.now(),
  };
}
export function ItemForm({
  lib,
  api,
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
        recommended: (draft.recommended ?? "").trim(),
        tags: parseTags(tagText),
      };
      if (!itemSchema.safeParse(entry).success)
        throw Error(
          "Check the URLs, title and tags. Use web links and at most 30 tags.",
        );
      await api.upsertItem(entry);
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
            Title
            <input
              required
              value={draft.title}
              maxLength={256}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>
          <label>
            Author, artist or director
            <input
              value={draft.author}
              maxLength={180}
              onChange={(e) => patch({ author: e.target.value })}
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
          <div className="row wrap tagChips">
            {lib.tags.map((t) => {
              const on = parseTags(tagText).includes(t.name);
              return (
                <button
                  type="button"
                  key={t.name}
                  className={"soft tagChip" + (t.icon ? " tagChipIcon" : "")}
                  aria-label={t.name}
                  title={t.name}
                  aria-pressed={on}
                  style={
                    on
                      ? ({
                          ["--chip"]: t.color || "var(--btn)",
                        } as CSSProperties)
                      : undefined
                  }
                  onClick={() => tags(toggleTagText(tagText, t.name))}
                >
                  <Mark compact tag={t} />
                </button>
              );
            })}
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
            Recommended by
            <input
              placeholder="Names, separated by spaces"
              maxLength={180}
              value={draft.recommended ?? ""}
              onChange={(e) => patch({ recommended: e.target.value })}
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
                    await api.deleteItem(item.id);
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
