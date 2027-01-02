import type { Metadata } from "next";
import { profileDescription, profileTitle } from "../../../lib/handles";
import { configured, db } from "../../../lib/server";
import Library from "../../library";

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
  const title = loaded
    ? profileTitle(loaded.profile.username)
    : "MayLinks";
  const description = loaded
    ? profileDescription(loaded.profile.username, loaded.lists.length)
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
  // Renamed or unknown profiles use the same unavailable view as a revoked share.
  if (!loaded) return <Library share="unavailable" />;
  const initials =
    loaded.profile.username.trim().slice(0, 2).toUpperCase() || "?";
  return (
    <main className="profilePage">
      <div className="avatar profileAvatar" aria-hidden="true">
        {initials}
      </div>
      <h1>@{loaded.profile.username}</h1>
      {loaded.lists.length ? (
        <ul className="profileLists">
          {loaded.lists.map((list) => (
            <li key={list.slug}>
              <a
                href={"/u/" + loaded.profile.username + "/" + list.slug}
                target="_blank"
                rel="noopener"
              >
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
