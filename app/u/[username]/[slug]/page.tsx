import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import {
  sharePreviewDescription,
  sharePreviewTitle,
} from "../../../../lib/share-preview";
import { configured, db } from "../../../../lib/server";
import Library from "../../../library";

const fallback = {
  title: "MayLinks",
  description: "A personal library for your links.",
};
const preview = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "MayLinks",
};

async function loadList(username: string, slug: string) {
  if (!configured()) return null;
  try {
    return await (await db()).store.resolvePublicList(username, slug);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string; slug: string }>;
}): Promise<Metadata> {
  const { username, slug } = await params;
  let title = fallback.title;
  let description = fallback.description;
  const resolved = await loadList(username, slug);
  if (resolved?.redirect)
    permanentRedirect(
      "/u/" + resolved.profile.username + "/" + resolved.slug,
    );
  if (resolved) {
    const shared = await (await db()).store.findPublicPreview(resolved.token);
    if (shared) {
      title = sharePreviewTitle(shared.name, shared.ownerName);
      description = sharePreviewDescription(shared.ownerName, shared.count);
    }
  }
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

export default async function PublicList({
  params,
}: {
  params: Promise<{ username: string; slug: string }>;
}) {
  const { username, slug } = await params;
  const resolved = await loadList(username, slug);
  if (resolved?.redirect)
    permanentRedirect(
      "/u/" + resolved.profile.username + "/" + resolved.slug,
    );
  // Keep the same unavailable view as /share/<token> when the list is private.
  return <Library share={resolved?.token ?? "unavailable"} />;
}
