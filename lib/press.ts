export const PRESS_MS = 500;
export const PRESS_SLOP = 10;

export type Hold = {
  x: number;
  y: number;
  ready: boolean;
  moved: boolean;
  cancelled: boolean;
  fired: boolean;
};

export function beginHold(x: number, y: number): Hold {
  return { x, y, ready: false, moved: false, cancelled: false, fired: false };
}

/** Cancel if the pointer moves more than ~10px. After a chip fires, ignore movement. */
export function moveHold(hold: Hold, x: number, y: number): Hold {
  if (hold.fired || hold.cancelled || hold.moved) return hold;
  if (Math.hypot(x - hold.x, y - hold.y) > PRESS_SLOP)
    return { ...hold, moved: true, ready: false };
  return hold;
}

export function armHold(hold: Hold): Hold {
  if (hold.cancelled || hold.moved || hold.fired) return hold;
  return { ...hold, ready: true };
}

/** Chip long-press applies at 500ms. Cards stay armed until release. */
export function fireHold(hold: Hold): Hold {
  const armed = armHold(hold);
  if (!armed.ready) return armed;
  return { ...armed, fired: true };
}

export function cancelHold(hold: Hold): Hold {
  if (hold.fired) return hold;
  return { ...hold, cancelled: true, ready: false };
}

/** Card long-press opens a link on release, while still armed. */
export function releaseHold(hold: Hold | null) {
  if (!hold) return { fire: false, suppressClick: false };
  const fire = hold.ready && !hold.moved && !hold.cancelled && !hold.fired;
  return {
    fire,
    suppressClick: fire || hold.ready || hold.moved || hold.cancelled || hold.fired,
  };
}

/** Chip action already ran at 500ms; release only suppresses the tap. */
export function releaseChipHold(hold: Hold | null) {
  if (!hold) return { suppressClick: false };
  return {
    suppressClick: hold.fired || hold.moved || hold.cancelled || hold.ready,
  };
}
