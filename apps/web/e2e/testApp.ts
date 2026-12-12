import type { Page } from "@playwright/test";
import { testIds } from "../src/utils/testIds";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const mouseSleep = 10;

export class TestApp {
  public static async from(page: Page) {
    const app = new TestApp(page);
    await page.goto("/");
    return app;
  }

  constructor(private page: Page) {}

  async getLayerCanvasBuffer(index = 0) {
    const canvas = await this.page.getByTestId(testIds.canvasLayer(index)).elementHandle()!;
    const dataUrl = await canvas!.evaluate((node: HTMLCanvasElement) => node.toDataURL());
    const base64Data = dataUrl.split(",")[1];
    return Buffer.from(base64Data, "base64");
  }

  async getLayerPixel(position: { x: number; y: number }, index = 0) {
    const canvas = await this.page.getByTestId(testIds.canvasLayer(index));
    return canvas.evaluate((node: HTMLCanvasElement, { x, y }) => {
      // read from a copy, the layer canvas can have a context of a different type
      const copy = document.createElement("canvas");
      copy.width = node.width;
      copy.height = node.height;
      const context = copy.getContext("2d")!;
      context.drawImage(node, 0, 0);
      const { left, top, width, height } = node.getBoundingClientRect();
      const pixelX = Math.floor(((x - left) / width) * node.width);
      const pixelY = Math.floor(((y - top) / height) * node.height);
      return Array.from(context.getImageData(pixelX, pixelY, 1, 1).data);
    }, position);
  }

  async getLayerCanvasBoundingBox(index: number) {
    const locator = await this.page.getByTestId(testIds.canvasLayer(index));
    const canvas = await locator.elementHandle();
    return (await canvas!.boundingBox())!;
  }

  async selectTool(tool: string) {
    await this.page.getByTestId(testIds.toolButton(tool)).click();
  }

  async setToolSetting(settingKey: string, value: string) {
    const setting = await this.page.getByTestId(testIds.toolSetting(settingKey));
    const type = await setting.getAttribute("data-type");

    if (type === "color") {
      await setting.click();
      const input = await this.page.getByTestId(testIds.colorPickerHexInput);
      await input.fill(value);
      await setting.click();
      await this.page.getByRole("dialog").waitFor({ state: "detached" });
    }
    if (type?.startsWith("option")) {
      await setting.click();
      const select = await this.page.getByTestId(testIds.selectContent);
      await select.getByLabel(value).click();
      await select.waitFor({ state: "detached" });
    }
  }

  async moveMouse(x: number, y: number) {
    await this.page.mouse.move(x, y);
    await sleep(mouseSleep);
  }

  async mouseDown() {
    await this.page.mouse.down();
    await sleep(mouseSleep);
  }

  async mouseUp() {
    await this.page.mouse.up();
    await sleep(mouseSleep);
  }

  async applySelectedShape() {
    await this.page.getByTestId(testIds.canvasLayer(0)).focus();
    await this.page.keyboard.press("Enter");
    await sleep(100);
  }
}
