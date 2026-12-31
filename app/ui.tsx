import { useEffect, useState, type ReactNode } from "react";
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
    <span className="brand">
      <Link2 />
      Linklist
      <small>v{version}</small>
    </span>
  );
}
export function Mark({
  tag,
  compact = false,
}: {
  tag: Tag;
  compact?: boolean;
}) {
  const label = (
    <span style={{ color: compact ? tag.color : "var(--ink)" }}>
      {tag.name}
    </span>
  );
  return (
    <span className="mark" style={{ color: tag.color }}>
      {tag.icon ? (
        <TagIcon
          name={tag.icon}
          size={compact ? 17 : 18}
          fallback={compact ? label : undefined}
        />
      ) : !compact ? (
        <i />
      ) : null}
      {(!tag.icon || !compact) && label}
    </span>
  );
}
export function Cover({
  item,
  tint,
}: {
  item: Pick<Item, "image">;
  tint?: string;
}) {
  const [failed, setFailed] = useState("");
  const showImage = Boolean(item.image && item.image !== failed);
  return (
    <span
      className="cover"
      style={
        !showImage && tint
          ? {
              background: `linear-gradient(145deg, color-mix(in srgb, ${tint} 82%, #1c1524), color-mix(in srgb, ${tint} 38%, #09080f))`,
            }
          : undefined
      }
    >
      {showImage ? (
        <img
          loading="lazy"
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
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  detail?: boolean;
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
export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
