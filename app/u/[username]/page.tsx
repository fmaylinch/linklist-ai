import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { profileDescription, profileTitle } from "../../../lib/handles";
import { configured, db } from "../../../lib/server";

const preview = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "MayLinks",
};

async function loadProfile(username: string) {
  if (!configured()) return null;
  try {
    return await (await db()).store.listPublicLists(username);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const loaded = await loadProfile(username);
  if (loaded?.profile.redirect)
    permanentRedirect("/u/" + loaded.profile.username);
  const title = loaded
    ? profileTitle(loaded.profile.name, loaded.profile.username)
    : "MayLinks";
  const description = loaded
    ? profileDescription(loaded.profile.name, loaded.lists.length)
    : "A personal library for your links.";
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

export default async function Profile({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const loaded = await loadProfile(username);
  if (!loaded) notFound();
  if (loaded.profile.redirect)
    permanentRedirect("/u/" + loaded.profile.username);
  const initials = loaded.profile.name.trim().slice(0, 2).toUpperCase() || "?";
  return (
    <main className="profilePage">
      <div className="avatar profileAvatar" aria-hidden="true">
        {initials}
      </div>
      <h1>{loaded.profile.name}</h1>
      <p className="hint">@{loaded.profile.username}</p>
      {loaded.lists.length ? (
        <ul className="profileLists">
          {loaded.lists.map((list) => (
            <li key={list.slug}>
              <a href={"/u/" + loaded.profile.username + "/" + list.slug}>
                <strong>{list.name}</strong>
                <span>
                  {list.count === 1 ? "1 item" : list.count + " items"}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">No public lists yet.</p>
      )}
    </main>
  );
}
