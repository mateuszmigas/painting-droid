import { expect, type Page, test } from "@playwright/test";
import { TestApp } from "./testApp";
import { mouseActionBetweenPoints } from "./utils";

const red = [255, 0, 0, 255];
const blue = [0, 0, 255, 255];
const transparent = [0, 0, 0, 0];

// blue ellipse on top of a red rectangle, both centered on the canvas
const setup = async (page: Page) => {
  const app = await TestApp.from(page);
  const box = await app.getLayerCanvasBoundingBox(0);
  const center = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  const at = (x: number, y: number) => ({ x: center.x + x, y: center.y + y });

  await app.selectTool("shape");
  for (const { type, color, size } of [
    { type: "Rectangle", color: "#ff0000", size: 150 },
    { type: "Ellipse", color: "#0000ff", size: 100 },
  ]) {
    await app.setToolSetting("type", type);
    await app.setToolSetting("fillColor", color);
    await app.setToolSetting("strokeColor", color);
    await mouseActionBetweenPoints(app, [at(-size, -size), at(size, size)]);
    await app.applySelectedShape();
  }
  await expect.poll(() => app.getLayerPixel(at(0, 0))).toEqual(blue);
  await expect.poll(() => app.getLayerPixel(at(-90, -90))).toEqual(red);

  return { app, at };
};

const historyItem = (page: Page) => page.getByText("Clear Selected Area", { exact: true });

test.describe("clear selected area", () => {
  test.skip(({ browserName }) => browserName === "webkit", "This test is disabled for WebKit");

  for (const key of ["Delete", "Backspace"]) {
    test(`clears rectangle selection with ${key} and supports undo and redo`, async ({ page }) => {
      const { app, at } = await setup(page);
      const before = await app.getLayerCanvasBuffer();
      await app.selectTool("rectangleSelect");
      await mouseActionBetweenPoints(app, [at(-120, -120), at(0, 0)]);
      await expect(page.getByText("Select Rectangle", { exact: true })).toBeVisible();

      await page.keyboard.press(key);
      await expect.poll(() => app.getLayerPixel(at(-60, -60))).toEqual(transparent);
      expect(await app.getLayerPixel(at(-110, -110))).toEqual(transparent);
      expect(await app.getLayerPixel(at(-130, -130))).toEqual(red);
      expect(await app.getLayerPixel(at(20, 20))).toEqual(blue);
      await expect(historyItem(page)).toHaveCount(1);
      const after = await app.getLayerCanvasBuffer();

      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => app.getLayerPixel(at(-60, -60))).toEqual(blue);
      expect((await app.getLayerCanvasBuffer()).equals(before)).toBe(true);

      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect.poll(() => app.getLayerPixel(at(-60, -60))).toEqual(transparent);
      expect((await app.getLayerCanvasBuffer()).equals(after)).toBe(true);
    });
  }

  test("clears only the shape selected with magic wand", async ({ page }) => {
    const { app, at } = await setup(page);
    await app.selectTool("magicWand");
    await mouseActionBetweenPoints(app, [at(0, 0)]);
    await expect(page.getByText("Select Area", { exact: true })).toBeVisible();

    await page.keyboard.press("Delete");
    await expect.poll(() => app.getLayerPixel(at(0, 0))).toEqual(transparent);
    expect(await app.getLayerPixel(at(-90, 0))).toEqual(transparent);
    for (const [x, y] of [
      [-90, -90],
      [90, -90],
      [-90, 90],
      [90, 90],
    ]) {
      expect(await app.getLayerPixel(at(x, y))).toEqual(red);
    }
  });

  test("clears the area under a moved selection", async ({ page }) => {
    const { app, at } = await setup(page);
    await app.selectTool("rectangleSelect");
    await mouseActionBetweenPoints(app, [at(-120, -120), at(-40, -40)]);
    await expect(page.getByText("Select Rectangle", { exact: true })).toBeVisible();
    await mouseActionBetweenPoints(app, [at(-80, -80), at(20, 20)]);
    await expect(page.getByText("Transform Selection", { exact: true })).toBeVisible();

    await page.keyboard.press("Delete");
    await expect.poll(() => app.getLayerPixel(at(20, 20))).toEqual(transparent);
    expect(await app.getLayerPixel(at(-110, -110))).toEqual(red);
    expect(await app.getLayerPixel(at(-50, -50))).toEqual(blue);
  });

  test("clears selection with a command", async ({ page }) => {
    const { app, at } = await setup(page);
    await app.selectTool("rectangleSelect");
    await mouseActionBetweenPoints(app, [at(-50, -50), at(50, 50)]);
    await expect(page.getByText("Select Rectangle", { exact: true })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("option", { name: "Clear Selected Area" }).click();
    await expect.poll(() => app.getLayerPixel(at(0, 0))).toEqual(transparent);
  });

  test("does nothing without a selection", async ({ page }) => {
    const { app } = await setup(page);
    const before = await app.getLayerCanvasBuffer();
    await page.keyboard.press("Delete");
    await page.keyboard.press("Backspace");
    await page.waitForTimeout(200);
    expect((await app.getLayerCanvasBuffer()).equals(before)).toBe(true);
    await expect(historyItem(page)).toHaveCount(0);
  });

  test("does not clear selection while typing in the chat", async ({ page }) => {
    await page.addInitScript(() => {
      const userModels = [{ id: "1", type: "ollama/llava", display: "Chat model" }];
      localStorage.setItem("settings", JSON.stringify({ state: { userModels }, version: 6 }));
    });
    const { app, at } = await setup(page);
    await app.selectTool("rectangleSelect");
    await mouseActionBetweenPoints(app, [at(-50, -50), at(50, 50)]);
    await expect(page.getByText("Select Rectangle", { exact: true })).toBeVisible();
    await page.getByTitle("Open Chat").click();
    const input = page.getByRole("dialog").getByRole("textbox");
    await input.fill("abc");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Home");
    await page.keyboard.press("Delete");
    await expect(input).toHaveValue("b");
    await page.waitForTimeout(200);
    expect(await app.getLayerPixel(at(0, 0))).toEqual(blue);
    await expect(historyItem(page)).toHaveCount(0);
  });
});
