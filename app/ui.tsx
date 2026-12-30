import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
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
import { color, type Tag, type Item } from "../lib/model";
import { version } from "../package.json";
export const icons = {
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
};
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
  const Glyph = tag.icon ? icons[tag.icon] : null;
  return (
    <span className="mark" style={{ color: tag.color }}>
      {Glyph ? <Glyph size={compact ? 17 : 18} /> : !compact ? <i /> : null}
      {(!Glyph || !compact) && (
        <span style={{ color: compact ? tag.color : "var(--ink)" }}>
          {tag.name}
        </span>
      )}
    </span>
  );
}
export function Cover({ item }: { item: Pick<Item, "image"> }) {
  const [failed, setFailed] = useState("");
  return (
    <span className="cover">
      {item.image && item.image !== failed ? (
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
export function Meter({ score }: { score: Item["score"] }) {
  return score === null ? null : (
    <span
      className="meter"
      role="meter"
      aria-label="Score"
      aria-valuenow={score}
      aria-valuemin={0}
      aria-valuemax={100}
      title={score + " / 100"}
    >
      <span style={{ background: color(score), width: score + "%" }} />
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
