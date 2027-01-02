import test from "node:test";
import assert from "node:assert/strict";
import {
  sharePreviewDescription,
  sharePreviewTitle,
} from "../lib/share-preview.ts";

test("share previews use the filter name and username", () => {
  assert.equal(
    sharePreviewTitle("Movies and Series", "ferran"),
    "Movies and Series · ferran",
  );
  assert.equal(sharePreviewTitle("Movies and Series", ""), "Movies and Series");
  assert.equal(
    sharePreviewDescription("ferran", 20),
    "ferran's shared list on MayLinks · 20 items",
  );
  assert.equal(
    sharePreviewDescription("ferran", 1),
    "ferran's shared list on MayLinks · 1 item",
  );
  assert.equal(
    sharePreviewDescription("james", 2),
    "james' shared list on MayLinks · 2 items",
  );
  assert.equal(
    sharePreviewDescription("", 20),
    "Shared list on MayLinks · 20 items",
  );
});
