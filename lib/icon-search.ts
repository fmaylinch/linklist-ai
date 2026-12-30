import { shortcuts } from "./model.ts";
import { names } from "./generated-icons/names.ts";

const related: Record<string, string> = {
  Film: "movie cinema video entertainment",
  Clapperboard: "movie cinema video director",
  Popcorn: "movie cinema snack food",
  Projector: "movie cinema video",
  Tv: "movie series television screen",
  Disc: "cd album music",
  Disc3: "vinyl record album music",
  DiscAlbum: "vinyl record music",
  Headphones: "music audio listening",
  Guitar: "music instrument",
  Piano: "music instrument",
  Mic: "music audio microphone",
  Plane: "travel flight airplane airport",
  Luggage: "travel trip vacation suitcase",
  TrainFront: "travel trip railway",
  Bus: "travel trip transport",
  Car: "travel road trip transport",
  Map: "travel destination geography",
  MapPin: "travel destination location place",
  Hotel: "travel accommodation vacation",
  Utensils: "food dining restaurant meal",
  CookingPot: "food kitchen recipe",
  Pizza: "food restaurant meal",
  Soup: "food meal",
  Sandwich: "food lunch meal",
  Hamburger: "food meal",
  Coffee: "drink cafe tea",
  Heart: "love favorite favourite",
  Star: "rating favorite favourite",
  BookOpen: "reading literature",
  Gamepad2: "games gaming controller",
  Camera: "photo photography",
  Image: "photo picture art",
  Palette: "art color painting",
};
export function iconLabel(name: string) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2");
}
const entries = [...new Set([...shortcuts, ...names])].map((name) => ({
  name,
  key: name.toLowerCase(),
  keywords: related[name] ?? "",
}));
export function searchIcons(input: string) {
  const terms = input
    .toLowerCase()
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean);
  if (!terms.length) return names;
  const query = terms.join("");
  const exact = [],
    prefix = [],
    other = [];
  for (const { name, key, keywords } of entries) {
    if (key === query) exact.push(name);
    else if (key.startsWith(query)) prefix.push(name);
    else if (
      terms.every((term) => key.includes(term) || keywords.includes(term))
    )
      other.push(name);
  }
  return [...exact, ...prefix, ...other];
}
