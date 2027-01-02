import type { Metadata } from "next";
import { z } from "zod";
import {
  sharePreviewDescription,
  sharePreviewTitle,
} from "../../../lib/share-preview";
import { configured, db } from "../../../lib/server";
import Library from "../../library";

const fallback = {
  title: "MayLinks",
  description: "A personal library for your links.",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  let title = fallback.title;
  let description = fallback.description;
  let image = "/opengraph-image";
  let alt = "MayLinks personal library";
  try {
    if (configured() && z.uuid().safeParse(id).success) {
      const shared = await (await db()).store.findPublicPreview(id);
      if (shared) {
        title = sharePreviewTitle(shared.name, shared.ownerName);
        description = sharePreviewDescription(shared.ownerName, shared.count);
        image = "/share/" + id + "/opengraph-image";
        alt = title;
      }
    }
  } catch {
    // Unknown or unavailable shares keep the generic MayLinks preview.
  }
  const preview = {
    url: image,
    width: 1200,
    height: 630,
    alt,
  };
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: "MayLinks",
      title,
      description,
      images: [preview],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [preview],
    },
  };
}

export default async function Share({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Library share={(await params).id} />;
}
