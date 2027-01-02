import { z } from "zod";
import { ownerDisplayName } from "../../../lib/share-preview";
import { configured, db } from "../../../lib/server";
import { ogCard, ogContentType, ogSize } from "../../og-card";

export const alt = "MayLinks shared list";
export const size = ogSize;
export const contentType = ogContentType;

const fallbackTitle = "MayLinks";
const fallbackSubtitle =
  "Personal library for movies, series, books, and links.";

export default async function ShareOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let title = fallbackTitle;
  let subtitle = fallbackSubtitle;
  try {
    const { id } = await params;
    if (configured() && z.uuid().safeParse(id).success) {
      const shared = await (await db()).store.findPublicPreview(id);
      if (shared) {
        title = shared.name;
        subtitle =
          ownerDisplayName(shared.ownerName) || "Shared list on MayLinks";
      }
    }
  } catch {
    // Invalid or unavailable shares keep the generic MayLinks card.
  }
  return ogCard(title, subtitle);
}
