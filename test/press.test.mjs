import test from "node:test";
import assert from "node:assert/strict";
import {
  PRESS_SLOP,
  armHold,
  beginHold,
  cancelHold,
  fireHold,
  moveHold,
  releaseChipHold,
  releaseHold,
} from "../lib/press.ts";

test("card long-press arms at 500ms and fires only on release", () => {
  let hold = beginHold(10, 10);
  hold = moveHold(hold, 10 + PRESS_SLOP, 10);
  hold = armHold(hold);
  assert.equal(hold.ready, true);
  assert.equal(hold.fired, false);
  assert.deepEqual(releaseHold(hold), { fire: true, suppressClick: true });
});

test("card movement before or after arming cancels the release action", () => {
  let before = moveHold(beginHold(0, 0), 11, 0);
  before = armHold(before);
  assert.deepEqual(releaseHold(before), { fire: false, suppressClick: true });

  let after = armHold(beginHold(0, 0));
  after = moveHold(after, 0, 11);
  assert.equal(after.ready, false);
  assert.deepEqual(releaseHold(after), { fire: false, suppressClick: true });
});

test("chip long-press fires at 500ms and ignores later movement", () => {
  let hold = fireHold(beginHold(0, 0));
  assert.equal(hold.fired, true);
  hold = moveHold(hold, 40, 0);
  hold = cancelHold(hold);
  assert.equal(hold.fired, true);
  assert.equal(hold.moved, false);
  assert.deepEqual(releaseChipHold(hold), { suppressClick: true });
  assert.deepEqual(releaseHold(hold), { fire: false, suppressClick: true });
});

test("chip movement or cancel before 500ms prevents firing", () => {
  let moved = fireHold(moveHold(beginHold(0, 0), 11, 0));
  assert.equal(moved.fired, false);
  assert.deepEqual(releaseChipHold(moved), { suppressClick: true });

  let cancelled = fireHold(cancelHold(beginHold(0, 0)));
  assert.equal(cancelled.fired, false);
  assert.deepEqual(releaseChipHold(cancelled), { suppressClick: true });
});

test("a short still tap does not fire the long-press action", () => {
  const hold = beginHold(2, 2);
  assert.deepEqual(releaseHold(hold), { fire: false, suppressClick: false });
  assert.deepEqual(releaseChipHold(hold), { suppressClick: false });
});
