/** Trim a display name and accept 1–60 characters. */
export function displayName(value: unknown) {
  const name = String(value ?? "").trim();
  if (!name || name.length > 60) return null;
  return name;
}
