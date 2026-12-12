import type { Key } from "./key";
import { isApple } from "./platform";

export type KeyGesture = {
  key: Key;
  ctrl: boolean;
  shift: boolean;
  meta: boolean;
  alt: boolean;
};

export const createSystemKeyGesture = (input: {
  key: Key;
  ctrlOrCmd?: boolean;
  shift?: boolean;
  alt?: boolean;
}): KeyGesture => {
  return isApple() ? createKeyGesture({ ...input, meta: true }) : createKeyGesture({ ...input, ctrl: true });
};

export const createKeyGesture = (input: {
  key: Key;
  ctrl?: boolean;
  shift?: boolean;
  meta?: boolean;
  alt?: boolean;
}): KeyGesture => ({
  key: input.key,
  ctrl: input.ctrl || false,
  shift: input.shift || false,
  meta: input.meta || false,
  alt: input.alt || false,
});

export const hasCommandModifier = (keyGesture: KeyGesture) => keyGesture.ctrl || keyGesture.meta || keyGesture.alt;

export const keyGestureToString = (keyGesture: KeyGesture) =>
  [
    ...Array.from(
      `${keyGesture.ctrl ? "⌃" : ""}${keyGesture.alt ? "⌥" : ""}${
        keyGesture.shift ? "⇧" : ""
      }${keyGesture.meta ? "⌘" : ""}`,
    ),
    keyGesture.key,
  ].join("");

export const keyGestureToAccelerator = (keyGesture: KeyGesture) =>
  [
    ...Array.from(
      `${keyGesture.ctrl ? "Ctrl+" : ""}${keyGesture.alt ? "Alt+" : ""}${
        keyGesture.shift ? "Shift+" : ""
      }${keyGesture.meta ? "Cmd+" : ""}`,
    ),
    keyGesture.key,
  ].join("");

const mapCodeToKey = (code: string): Key => {
  return code.toUpperCase() as Key;
};

const isSymbolKey = (key: Key) => key === "[" || key === "]";

export const eventToKeyGesture = (e: KeyboardEvent | React.KeyboardEvent<Element>): KeyGesture => {
  const key = mapCodeToKey(e.key);

  if (isSymbolKey(key)) {
    // Many layouts need a modifier to type these, e.g. German uses AltGr+8 (reported as Ctrl+Alt on Windows)
    // and Option+5 on macOS. Those modifiers are part of typing the character, not of the gesture.
    return { key, alt: false, shift: false, meta: e.metaKey, ctrl: e.ctrlKey && !e.altKey };
  }

  return { key, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey, ctrl: e.ctrlKey };
};
