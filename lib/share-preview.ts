/** Public share previews use the owner's username and never the email. */
export function sharePreviewTitle(filterName: string, username: string) {
  const owner = String(username ?? "")
    .trim()
    .toLowerCase();
  return owner ? filterName + " · " + owner : filterName;
}

export function sharePreviewDescription(username: string, count: number) {
  const owner = String(username ?? "")
    .trim()
    .toLowerCase();
  const items = count === 1 ? "1 item" : count + " items";
  if (!owner) return "Shared list on MayLinks · " + items;
  const possessive = /s$/i.test(owner) ? owner + "'" : owner + "'s";
  return possessive + " shared list on MayLinks · " + items;
}
