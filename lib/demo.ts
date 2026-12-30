import type { Library, Item } from "./model.ts";
const entries: [string, string, string, number, string, string, string][] = [
  [
    "See You in the Dark",
    "Softcult",
    "music cd",
    91,
    "A six-song EP filled with hazy guitars and close harmonies.",
    "Bandcamp",
    "https://softcult.bandcamp.com/album/see-you-in-the-dark",
  ],
  [
    "Dune: Part Two",
    "Denis Villeneuve",
    "film sci-fi",
    86,
    "A young exile in the desert faces a choice between the people he loves and the future he fears.",
    "IMDb",
    "https://www.imdb.com/title/tt15239678/",
  ],
  [
    "The Creative Act",
    "Rick Rubin",
    "books creativity",
    77,
    "Short reflections on noticing, experimenting, and building a creative practice.",
    "Publisher",
    "https://www.penguinrandomhouse.com/books/717356/the-creative-act-by-rick-rubin/",
  ],
  [
    "In Rainbows",
    "Radiohead",
    "music vinyl",
    95,
    "Radiohead’s seventh album moves from the restless rhythms of “15 Step” to the quiet piano of “Videotape.”",
    "Spotify",
    "https://open.spotify.com/album/5vkqYmiPBYLaalcmjujWxK",
  ],
  [
    "Perfect Days",
    "Wim Wenders",
    "film drama",
    70,
    "Days in Tokyo unfold through small rituals, old cassette tapes, and the play of sunlight through leaves.",
    "Letterboxd",
    "https://letterboxd.com/film/perfect-days-2023/",
  ],
  [
    "Forms of Light",
    "Studio Koto",
    "design web",
    52,
    "A study of sculptural forms exploring light and shadow across a single shade of blue.",
    "Koto",
    "https://koto.studio/",
  ],
];
export function sample(): Library {
  const items = entries.map(
    ([title, author, tags, score, description, name, url], idx): Item => ({
      id: "sample" + idx,
      title,
      author,
      tags: tags.split(" "),
      score,
      description,
      image: "/covers/" + idx + ".webp",
      links: [{ name, url }],
      favorite: idx === 1,
      added: Date.UTC(2025, 9, 20 - idx),
    }),
  );
  items[3].links.push(
    {
      name: "Apple Music",
      url: "https://music.apple.com/us/album/in-rainbows/1109714933",
    },
    { name: "Radiohead", url: "https://www.radiohead.com/" },
  );
  return {
    items,
    tags: [
      { name: "music", color: "#a78bfa", icon: "Music" },
      { name: "film", color: "#ff786c", icon: "Film" },
      { name: "books", color: "#63d68e", icon: "Book" },
      { name: "design", color: "#61a6ff", icon: "Palette" },
      { name: "cd", color: "#ffc1da", icon: "Disc" },
      ...["sci-fi", "creativity", "vinyl", "drama", "web"].map((name) => ({
        name,
      })),
    ],
    filters: [
      ["Shoegaze CDs", ".music .cd"],
      ["Movie night", ".film"],
      ["Design picks", ".design"],
    ].map(([name, query], i) => ({
      id: "ba5209d1-1b9b-4e88-a28b-2b55baf6c00" + i,
      name,
      query,
      token: null,
      favorites: false,
    })),
  };
}
