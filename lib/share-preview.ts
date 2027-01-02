/** Public share previews use the Better Auth display name and never the email. */
export function ownerDisplayName(name: unknown) {
  const value = String(name ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!value || value.includes("@")) return "";
  return value;
}

export function sharePreviewTitle(filterName: string, ownerName: string) {
  const owner = ownerDisplayName(ownerName);
  return owner ? filterName + " · " + owner : filterName;
}

export function sharePreviewDescription(ownerName: string, count: number) {
  const owner = ownerDisplayName(ownerName);
  const items = count === 1 ? "1 item" : count + " items";
  if (!owner) return "Shared list on MayLinks · " + items;
  const possessive = /s$/i.test(owner) ? owner + "'" : owner + "'s";
  return possessive + " shared list on MayLinks · " + items;
}
