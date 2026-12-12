import { describe, expect, test, vi } from "vitest";
import { stepToolSize } from "./toolSize";

vi.mock("@tauri-apps/api/core", () => ({}));

describe("stepToolSize", () => {
  test.each(["brush", "eraser"] as const)("moves %s through its size options and stops at the ends", (toolId) => {
    const collect = (start: number, direction: "previous" | "next") => {
      const sizes: unknown[] = [];
      let settings: Record<string, unknown> = { size: start };
      for (let i = 0; i < 7; i++) {
        settings = stepToolSize(toolId, settings, direction);
        sizes.push(settings.size);
      }
      return sizes;
    };

    expect(collect(1, "next")).toEqual([3, 5, 10, 20, 50, 50, 50]);
    expect(collect(50, "previous")).toEqual([20, 10, 5, 3, 1, 1, 1]);
  });

  test("changes the spray range and keeps other settings", () => {
    const settings = { density: 10, range: 20 };
    expect(stepToolSize("spray", settings, "next")).toEqual({ density: 10, range: 50 });
    expect(stepToolSize("spray", settings, "previous")).toEqual({ density: 10, range: 10 });
  });

  test("starts from the default when the size is not set", () => {
    expect(stepToolSize("brush", {}, "next")).toEqual({ size: 5 });
  });

  test("moves to the nearest option when the size is not one of them", () => {
    expect(stepToolSize("brush", { size: 7 }, "next")).toEqual({ size: 10 });
    expect(stepToolSize("brush", { size: 7 }, "previous")).toEqual({ size: 5 });
  });

  test.each(["pencil", "fill", "rectangleSelect", "magicWand", "shape"] as const)("does nothing for %s", (toolId) => {
    const settings = { strokeWidth: 3, tolerance: 10 };
    expect(stepToolSize(toolId, settings, "next")).toBe(settings);
    expect(stepToolSize(toolId, settings, "previous")).toBe(settings);
  });
});
