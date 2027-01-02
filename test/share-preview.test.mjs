import test from "node:test";
import assert from "node:assert/strict";
import {
  ownerDisplayName,
  sharePreviewDescription,
  sharePreviewTitle,
} from "../lib/share-preview.ts";

test("share previews use the filter name and Better Auth display name", () => {
  assert.equal(ownerDisplayName("Ferran"), "Ferran");
  assert.equal(ownerDisplayName("  Ferran  Maylinch "), "Ferran Maylinch");
  assert.equal(ownerDisplayName(""), "");
  assert.equal(ownerDisplayName("ferran@example.com"), "");
  assert.equal(
    sharePreviewTitle("Movies and Series", "Ferran"),
    "Movies and Series · Ferran",
  );
  assert.equal(sharePreviewTitle("Movies and Series", ""), "Movies and Series");
  assert.equal(
    sharePreviewTitle("Movies and Series", "ferran@example.com"),
    "Movies and Series",
  );
  assert.equal(
    sharePreviewDescription("Ferran", 20),
    "Ferran's shared list on MayLinks · 20 items",
  );
  assert.equal(
    sharePreviewDescription("Ferran", 1),
    "Ferran's shared list on MayLinks · 1 item",
  );
  assert.equal(
    sharePreviewDescription("", 20),
    "Shared list on MayLinks · 20 items",
  );
});
