import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { shortcuts } from "../lib/model";
import { pageSize } from "../lib/generated-icons/names";
import { iconLabel, searchIcons } from "../lib/icon-search";
import { TagIcon } from "./ui";

export function IconPicker({
  icon,
  pick,
}: {
  icon?: string;
  pick: (value?: string) => void;
}) {
  const [query, search] = useState("");
  const [input, setInput] = useState("");
  const [page, go] = useState(0);
  // Avoid requesting new packs for intermediate keystrokes.
  useEffect(() => {
    if (input === query) return;
    const timer = setTimeout(() => {
      search(input);
      go(0);
    }, 150);
    return () => clearTimeout(timer);
  }, [input, query]);
  const results = searchIcons(query);
  const offset = query.trim() ? 0 : 1;
  const start = (page - offset) * pageSize;
  const visible =
    start < 0 ? shortcuts : results.slice(start, start + pageSize);
  const pages = Math.ceil(results.length / pageSize) + offset;
  return (
    <div className="iconPicker">
      <div className="row between">
        <strong>Icon{icon && " · " + iconLabel(icon)}</strong>
        <button
          className="textBtn"
          type="button"
          onClick={() => pick(undefined)}
        >
          Use name only
        </button>
      </div>
      <input
        type="search"
        aria-label="Search icons"
        placeholder="Search icons, e.g. movie, travel, food"
        value={input}
        maxLength={70}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const match = input === query ? visible[0] : searchIcons(input)[0];
            if (match) pick(match);
          }
        }}
      />
      <div className="glyphs">
        {visible.map((n) => (
          <button
            key={n}
            type="button"
            title={iconLabel(n)}
            aria-label={iconLabel(n)}
            disabled={input !== query}
            aria-pressed={icon === n}
            className={icon === n ? "chosen" : ""}
            onClick={() => pick(n)}
          >
            <TagIcon name={n} size={20} />
          </button>
        ))}
      </div>
      <div className="row between">
        <span role="status" className="hint">
          {!results.length
            ? "No icons found"
            : start < 0
              ? "Shortcuts · " + results.length + " icons"
              : start +
                1 +
                "–" +
                (start + visible.length) +
                " of " +
                results.length}
        </span>
        {pages > 1 && (
          <div className="row">
            <button
              type="button"
              className="square"
              aria-label="Previous icons"
              disabled={page === 0}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="square"
              aria-label="Next icons"
              disabled={page + 1 >= pages}
              onClick={() => go(page + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
