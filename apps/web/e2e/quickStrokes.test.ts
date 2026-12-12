import { expect, type Page, test } from "@playwright/test";
import { testIds } from "../src/utils/testIds";
import { TestApp } from "./testApp";
import { mouseActionBetweenPoints } from "./utils";

// positions relative to the canvas size
const strokes = [
  { from: [0.2, 0.2], to: [0.2, 0.5] },
  { from: [0.5, 0.2], to: [0.5, 0.5] },
  { from: [0.8, 0.2], to: [0.8, 0.5] },
];

const setup = async (page: Page, tool: string) => {
  // saving a stroke takes longer than starting the next one
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      toBlob.call(this, (blob) => setTimeout(() => callback(blob), 300), ...args);
    };
  });
  const app = await TestApp.from(page);
  const box = await app.getLayerCanvasBoundingBox(0);
  const toScreen = ([x, y]: number[]) => ({ x: box.x + box.width * x, y: box.y + box.height * y });

  if (tool === "eraser") {
    await app.selectTool("fill");
    await mouseActionBetweenPoints(app, [toScreen([0.5, 0.5])]);
    await expect(page.getByText("Fill", { exact: true })).toBeVisible();
    await expect.poll(async () => (await app.getLayerPixel(toScreen([0.1, 0.1])))[3]).toBe(255);
  }
  await app.selectTool(tool);

  // checks an area, because the spray is random
  const isStrokeAt = (position: number[]) =>
    page.getByTestId(testIds.canvasLayer(0)).evaluate(
      (canvas: HTMLCanvasElement, { position: [x, y], isEraser }) => {
        const size = 20;
        const { data } = canvas
          .getContext("2d")!
          .getImageData(canvas.width * x - size / 2, canvas.height * y - size / 2, size, size);
        const painted = data.filter((value, index) => index % 4 === 3 && value > 0).length;
        return isEraser ? painted < size * size : painted > 0;
      },
      { position, isEraser: tool === "eraser" },
    );
  const getStrokes = () =>
    Promise.all(strokes.map(async ({ from, to }) => [await isStrokeAt(from), await isStrokeAt(to)]));

  const background = await app.getLayerPixel(toScreen([0.05, 0.9]));
  const expectStrokes = async (count: number) => {
    await expect.poll(getStrokes).toEqual(strokes.map((_, index) => [index < count, index < count]));
    expect(await app.getLayerPixel(toScreen([0.05, 0.9]))).toEqual(background);
  };
  const draw = async ({ from, to }: (typeof strokes)[number], beforeMouseUp?: () => Promise<void>) => {
    const start = toScreen(from);
    const end = toScreen(to);
    await app.moveMouse(start.x, start.y);
    await app.mouseDown();
    await app.moveMouse(start.x + 5, start.y + 5);
    await expect.poll(() => isStrokeAt(from)).toBe(true);
    await app.moveMouse(end.x, end.y);
    await beforeMouseUp?.();
    await app.mouseUp();
  };
  return { draw, expectStrokes };
};

const undo = (page: Page) => page.keyboard.press("ControlOrMeta+z");

test.describe("quick consecutive strokes", () => {
  for (const { tool, name } of [
    { tool: "eraser", name: "Eraser" },
    { tool: "brush", name: "Brush" },
    { tool: "pencil", name: "Pencil" },
    { tool: "spray", name: "Spray" },
  ]) {
    test(`keeps the ${tool} stroke started before the previous one is saved`, async ({ page }) => {
      const { draw, expectStrokes } = await setup(page, tool);
      const historyItems = page.locator(".truncate").getByText(name, { exact: true });

      await draw(strokes[0]);
      await draw(strokes[1], async () => {
        await expect(historyItems).toHaveCount(1);
        await page.waitForTimeout(100);
      });
      await expect(historyItems).toHaveCount(2);
      await page.waitForTimeout(100);
      await expectStrokes(2);

      await undo(page);
      await expectStrokes(1);
      await undo(page);
      await expectStrokes(0);
    });
  }

  test("keeps strokes finished before the first one is saved", async ({ page }) => {
    const { draw, expectStrokes } = await setup(page, "brush");
    for (const stroke of strokes) {
      await draw(stroke);
    }
    await expect(page.locator(".truncate").getByText("Brush", { exact: true })).toHaveCount(3);
    await page.waitForTimeout(100);
    await expectStrokes(3);

    for (const count of [2, 1, 0]) {
      await undo(page);
      await expectStrokes(count);
    }
    for (const count of [1, 2, 3]) {
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expectStrokes(count);
    }
  });
});
