// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { type CanvasShape, type CanvasState, createDefaultCanvasState } from "@/canvas/canvasState";
import { command } from "./clearSelectedArea";
import type { CommandContext } from "./context";

const data = new Blob([], { type: "image/png" });
const boundingBox = { x: 0, y: 0, width: 10, height: 10 };
const selection: CanvasShape = {
  id: "1",
  type: "captured-rectangle",
  boundingBox,
  capturedArea: { box: boundingBox, data },
};
const drawnShape: CanvasShape = {
  id: "1",
  type: "drawn-rectangle",
  boundingBox,
  fill: { r: 0, g: 0, b: 0, a: 1 },
  stroke: { color: { r: 0, g: 0, b: 0, a: 1 }, width: 1 },
};

const executeWith = async (options: { shape?: CanvasShape; layerData: Blob | null }) => {
  const defaultState = createDefaultCanvasState({ width: 100, height: 100 });
  const canvasData: CanvasState = {
    ...defaultState,
    layers: [{ ...defaultState.layers[0], data: options.layerData }],
    shapes: options.shape ? { [options.shape.id]: options.shape } : {},
    activeShapeId: options.shape?.id ?? null,
  };
  const execute = vi.fn();
  await command.execute({
    stores: { workspaces: () => ({ activeWorkspaceId: "w", workspaces: [{ id: "w", canvasData }] }) },
    canvasActionDispatcher: { execute },
  } as unknown as CommandContext);
  return execute;
};

describe("clear selected area", () => {
  test("should clear the selection with a single action", async () => {
    const execute = await executeWith({ shape: selection, layerData: data });
    expect(execute).toHaveBeenCalledExactlyOnceWith("cutCapturedArea", {
      display: "Clear Selected Area",
      icon: "eraser",
    });
  });

  test("should do nothing without a selection", async () => {
    expect(await executeWith({ layerData: data })).not.toHaveBeenCalled();
  });

  test("should do nothing when the active shape is not a selection", async () => {
    expect(await executeWith({ shape: drawnShape, layerData: data })).not.toHaveBeenCalled();
  });

  test("should do nothing when the layer is empty", async () => {
    expect(await executeWith({ shape: selection, layerData: null })).not.toHaveBeenCalled();
  });
});
