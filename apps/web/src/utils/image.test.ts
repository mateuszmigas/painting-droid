import { describe, expect, test } from "vitest";
import { calculateFilledBoundingBox } from "./image";

describe("calculateFilledBoundingBox", () => {
  test("should include the last filled row and column", () => {
    // biome-ignore format: keep the mask readable
    const data = new Uint8ClampedArray([
      0, 0, 0, 0,
      0, 1, 1, 0,
      0, 1, 1, 0,
      0, 0, 1, 0,
    ]);
    expect(calculateFilledBoundingBox({ width: 4, height: 4, data })).toEqual({ x: 1, y: 1, width: 2, height: 3 });
  });

  test("should return 1x1 box for a single pixel", () => {
    const data = new Uint8ClampedArray([0, 0, 0, 1]);
    expect(calculateFilledBoundingBox({ width: 2, height: 2, data })).toEqual({ x: 1, y: 1, width: 1, height: 1 });
  });
});
