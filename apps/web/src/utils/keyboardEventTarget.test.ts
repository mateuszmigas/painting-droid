// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { isTypingArea } from "./keyboardEventTarget";

const query = (html: string) => {
  document.body.innerHTML = html;
  return document.querySelector("[data-target]");
};

describe("isTypingArea", () => {
  test.each([
    "<input data-target />",
    "<textarea data-target></textarea>",
    '<div contenteditable="true"><span data-target></span></div>',
    '<div role="dialog"><button data-target></button></div>',
  ])("should be true for %s", (html) => {
    expect(isTypingArea(query(html))).toBe(true);
  });

  test.each([
    "<button data-target></button>",
    "<canvas data-target></canvas>",
    '<div contenteditable="false"><span data-target></span></div>',
  ])("should be false for %s", (html) => {
    expect(isTypingArea(query(html))).toBe(false);
  });

  test("should be false when the target is not an element", () => {
    expect(isTypingArea(null)).toBe(false);
    expect(isTypingArea(window)).toBe(false);
  });
});
