import { ogCard, ogContentType, ogSize } from "./og-card";

export const alt = "MayLinks personal library";
export const size = ogSize;
export const contentType = ogContentType;

export default function OpenGraphImage() {
  return ogCard(
    "MayLinks",
    "Personal library for movies, series, books, and links.",
  );
}
