import { expect, type Page, test } from "@playwright/test";
import { testIds } from "../src/utils/testIds";
import { TestApp } from "./testApp";
import { mouseActionBetweenPoints } from "./utils";

const setting = (page: Page, key: string) => page.getByTestId(testIds.toolSetting(key));

const getPaintedHeight = (page: Page, canvasX: number) =>
  page.getByTestId(testIds.canvasLayer(0)).evaluate((canvas: HTMLCanvasElement, x) => {
    const { data } = canvas.getContext("2d")!.getImageData(x, 0, 1, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      // strokes are drawn in blue on white or transparent background
      if (data[i + 3] > 127 && data[i] < 128) count++;
    }
    return count;
  }, canvasX);

test.describe("tool size shortcut", () => {
  for (const { tool, key, initial, larger } of [
    { tool: "brush", key: "size", initial: "3px", larger: "5px" },
    { tool: "eraser", key: "size", initial: "3px", larger: "5px" },
    { tool: "spray", key: "range", initial: "20px", larger: "50px" },
  ]) {
    test(`changes ${tool} size`, async ({ page }) => {
      const app = await TestApp.from(page);
      await app.selectTool(tool);
      await expect(setting(page, key)).toHaveText(initial);
      await page.keyboard.press("]");
      await expect(setting(page, key)).toHaveText(larger);
      await page.keyboard.press("[");
      await expect(setting(page, key)).toHaveText(initial);
    });
  }

  test("repeats while the key is held and stops at the limits", async ({ page }) => {
    const app = await TestApp.from(page);
    await app.selectTool("brush");
    for (let i = 0; i < 10; i++) {
      await page.keyboard.down("]");
    }
    await page.keyboard.up("]");
    await expect(setting(page, "size")).toHaveText("50px");
    for (let i = 0; i < 10; i++) {
      await page.keyboard.down("[");
    }
    await page.keyboard.up("[");
    await expect(setting(page, "size")).toHaveText("1px");
  });

  test("does nothing for tools without a size", async ({ page }) => {
    const app = await TestApp.from(page);
    await app.selectTool("shape");
    await page.keyboard.press("]");
    await expect(setting(page, "strokeWidth")).toHaveText("3px");
    await app.selectTool("brush");
    await expect(setting(page, "size")).toHaveText("3px");
  });

  test("uses the new size for the next stroke, not the current one", async ({ page }) => {
    const app = await TestApp.from(page);
    const box = await app.getLayerCanvasBoundingBox(0);
    const scale = await page
      .getByTestId(testIds.canvasLayer(0))
      .evaluate((canvas: HTMLCanvasElement) => canvas.width / canvas.getBoundingClientRect().width);
    const x = box.x + box.width / 2;
    const canvasX = Math.round((box.width / 2) * scale);
    const drawLine = (y: number) =>
      mouseActionBetweenPoints(app, [
        { x: x - 50, y },
        { x: x + 50, y },
      ]);

    await app.selectTool("brush");
    await app.setToolSetting("color", "#0000ff");
    await app.setToolSetting("size", "10px");

    await app.moveMouse(x - 50, box.y + 100);
    await app.mouseDown();
    await app.moveMouse(x, box.y + 100);
    await page.keyboard.press("]");
    await expect(setting(page, "size")).toHaveText("20px");
    await app.moveMouse(x + 50, box.y + 100);
    await app.mouseUp();
    const firstStroke = await getPaintedHeight(page, canvasX);
    expect(Math.abs(firstStroke - 10)).toBeLessThanOrEqual(1);

    await drawLine(box.y + 200);
    const bothStrokes = await getPaintedHeight(page, canvasX);
    expect(Math.abs(bothStrokes - firstStroke - 20)).toBeLessThanOrEqual(1);
  });

  test("does not fire while typing in the color picker", async ({ page }) => {
    const app = await TestApp.from(page);
    await app.selectTool("brush");
    await setting(page, "color").click();
    await page.getByTestId(testIds.colorPickerHexInput).focus();
    await page.keyboard.press("]");
    await page.keyboard.press("]");
    await expect(setting(page, "size")).toHaveText("3px");
  });

  test("does not fire while typing in the chat", async ({ page }) => {
    await page.addInitScript(() => {
      const userModels = [{ id: "1", type: "ollama/llava", display: "Chat model" }];
      localStorage.setItem("settings", JSON.stringify({ state: { userModels }, version: 6 }));
    });
    const app = await TestApp.from(page);
    await app.selectTool("brush");
    await page.getByTitle("Open Chat").click();
    const input = page.getByRole("dialog").getByRole("textbox");
    await input.click();
    await page.keyboard.type("a[0]]");
    await expect(input).toHaveValue("a[0]]");
    // AltGr+9 on a German keyboard is reported as Ctrl+Alt on Windows
    await input.dispatchEvent("keydown", { key: "]", ctrlKey: true, altKey: true, bubbles: true });
    await expect(setting(page, "size")).toHaveText("3px");
  });
});
