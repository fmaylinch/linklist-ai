import { useEffect, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  type LucideIcon,
  Music,
  Disc,
  Disc3,
  Film,
  Book,
  Globe,
  Headphones,
  Camera,
  Palette,
  Heart,
  Star,
  Gamepad,
  Tv,
  Guitar,
  Mic,
  Code,
  Bookmark,
  Coffee,
  Map as MapIcon,
  Newspaper,
  ShoppingBag,
  Utensils,
  Podcast,
  Monitor,
  Radio,
  Zap,
  Sparkles,
  Layers,
  X,
  Link2,
  Image as ImageIcon,
} from "lucide-react";
import { type Tag, type Item } from "../lib/model";
import { version } from "../package.json";
import { names, pageSize } from "../lib/generated-icons/names";
import { loaders } from "../lib/generated-icons/loaders";

const icons = new Map<string, LucideIcon>(
  Object.entries({
    Music,
    Disc,
    Vinyl: Disc3,
    Film,
    Book,
    Globe,
    Headphones,
    Camera,
    Palette,
    Heart,
    Star,
    Gamepad,
    Tv,
    Guitar,
    Mic,
    Code,
    Bookmark,
    Coffee,
    Map: MapIcon,
    Newspaper,
    ShoppingBag,
    Utensils,
    Podcast,
    Monitor,
    Radio,
    Zap,
    Sparkles,
    Layers,
  }),
);
const loaderFor = new Map(
  names.map((name, i) => [name, loaders[Math.floor(i / pageSize)]]),
);

export function TagIcon({
  name,
  size,
  fallback,
}: {
  name: string;
  size: number;
  fallback?: ReactNode;
}) {
  const [loaded, setLoaded] = useState<{ name: string; glyph: LucideIcon }>();
  const Glyph =
    icons.get(name) ?? (loaded?.name === name ? loaded.glyph : undefined);
  useEffect(() => {
    const load = loaderFor.get(name);
    if (Glyph || !load) return;
    let active = true;
    const show = () => {
      load()
        .then((pack) => {
          if (active) setLoaded({ name, glyph: pack[name] });
        })
        .catch(() => {
          // Retain the tag label when a new icon isn't cached offline.
        });
    };
    show();
    window.addEventListener("online", show);
    return () => {
      active = false;
      window.removeEventListener("online", show);
    };
  }, [name, Glyph]);
  return Glyph ? (
    <Glyph size={size} />
  ) : (
    (fallback ?? <span style={{ width: size, height: size }} />)
  );
}
export function Brand() {
  return (
    <a className="brand" href="/">
      <Link2 />
      MayLinks
      <small>v{version}</small>
    </a>
  );
}
export function Mark({
  tag,
  compact = false,
  named = false,
}: {
  tag: Tag;
  compact?: boolean;
  named?: boolean;
}) {
  const label = (
    <span
      style={{
        color:
          named && tag.icon ? undefined : compact ? tag.color : "var(--ink)",
      }}
    >
      {tag.name}
    </span>
  );
  return (
    <span className="mark" style={{ color: named ? undefined : tag.color }}>
      {tag.icon ? (
        <span style={{ color: tag.color, display: "inline-flex" }}>
          <TagIcon
            name={tag.icon}
            size={compact ? 17 : 18}
            fallback={compact && !named ? label : undefined}
          />
        </span>
      ) : !compact ? (
        <i />
      ) : null}
      {(!tag.icon || !compact || named) && label}
    </span>
  );
}
export function Cover({
  item,
  tint,
  priority = false,
}: {
  item: Pick<Item, "image">;
  tint?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState("");
  const showImage = Boolean(item.image && item.image !== failed);
  return (
    <span
      className="cover"
      style={
        tint
          ? {
              background: `linear-gradient(145deg, color-mix(in srgb, ${tint} 82%, #1c1524), color-mix(in srgb, ${tint} 38%, #09080f))`,
            }
          : undefined
      }
    >
      {showImage ? (
        <img
          key={item.image}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          ref={(image) => {
            if (image?.complete && image.naturalWidth)
              image.classList.add("ready");
          }}
          onLoad={(event) => event.currentTarget.classList.add("ready")}
          referrerPolicy="no-referrer"
          src={item.image}
          alt=""
          onError={() => setFailed(item.image)}
        />
      ) : (
        <ImageIcon size={54} />
      )}
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
  detail,
  onEscapeKeyDown,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  detail?: boolean;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          className={detail ? "sheet detail" : "sheet"}
          aria-describedby={undefined}
          onEscapeKeyDown={onEscapeKeyDown}
        >
          <div className={detail ? "sr-only" : "row between"}>
            <Dialog.Title>{title}</Dialog.Title>
            {!detail && (
              <button className="square" onClick={close} aria-label="Close">
                <X />
              </button>
            )}
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Lightbox({ src, close }: { src: string; close: () => void }) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const pointers = useRef(0);
  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Cover image"
      onPointerDown={(e) => {
        pointers.current += 1;
        if (pointers.current > 1) {
          start.current = null;
          return;
        }
        start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      }}
      onPointerUp={(e) => {
        pointers.current = Math.max(0, pointers.current - 1);
        const from = start.current;
        start.current = null;
        if (!from || pointers.current) return;
        const dx = e.clientX - from.x;
        const dy = e.clientY - from.y;
        const dist = Math.hypot(dx, dy);
        if (dy > 80 && Math.abs(dy) > Math.abs(dx)) {
          close();
          return;
        }
        if (
          dist < 10 &&
          Date.now() - from.t < 400 &&
          e.target === e.currentTarget
        )
          close();
      }}
      onPointerCancel={() => {
        pointers.current = Math.max(0, pointers.current - 1);
        start.current = null;
      }}
    >
      <button
        className="circle lightboxClose"
        aria-label="Close image"
        onClick={close}
      >
        <X />
      </button>
      <img src={src} alt="" referrerPolicy="no-referrer" />
    </div>
  );
}
export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
