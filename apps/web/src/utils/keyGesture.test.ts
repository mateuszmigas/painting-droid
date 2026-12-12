import { describe, expect, test } from "vitest";
import { createKeyGesture, eventToKeyGesture } from "./keyGesture";

const createEvent = (key: string, modifiers: Partial<KeyboardEvent> = {}) =>
  ({ key, altKey: false, shiftKey: false, metaKey: false, ctrlKey: false, ...modifiers }) as KeyboardEvent;

describe("eventToKeyGesture", () => {
  test("keeps modifiers for letters", () => {
    expect(eventToKeyGesture(createEvent("z", { ctrlKey: true, shiftKey: true }))).toEqual(
      createKeyGesture({ key: "Z", ctrl: true, shift: true }),
    );
    expect(eventToKeyGesture(createEvent("q", { ctrlKey: true, altKey: true }))).toEqual(
      createKeyGesture({ key: "Q", ctrl: true, alt: true }),
    );
  });

  test.each([
    ["no modifiers (US, AltGr on Linux)", {}],
    ["Ctrl+Alt (AltGr on Windows)", { ctrlKey: true, altKey: true }],
    ["Alt (Option on macOS)", { altKey: true }],
  ])("ignores modifiers used to type a bracket: %s", (_, modifiers) => {
    expect(eventToKeyGesture(createEvent("[", modifiers))).toEqual(createKeyGesture({ key: "[" }));
    expect(eventToKeyGesture(createEvent("]", modifiers))).toEqual(createKeyGesture({ key: "]" }));
  });

  test("keeps Ctrl and Cmd for brackets", () => {
    expect(eventToKeyGesture(createEvent("[", { ctrlKey: true }))).toEqual(createKeyGesture({ key: "[", ctrl: true }));
    expect(eventToKeyGesture(createEvent("]", { metaKey: true }))).toEqual(createKeyGesture({ key: "]", meta: true }));
  });
});
