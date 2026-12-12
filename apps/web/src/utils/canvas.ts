import { ensureArrayBuffer } from "./byteArray";
import type { BoundingBox, CanvasBitmapContext } from "./common";
import type { ImageCompressed, ImageCompressedData, ImageUncompressed } from "./imageData";

export const createCanvasContext = (width: number, height: number) => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d") as CanvasBitmapContext;
  return context;
};

export const clearContext = (context: CanvasBitmapContext) => {
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
};

export const convertToBlob = (context: CanvasBitmapContext, type: string) => {
  if (context instanceof OffscreenCanvasRenderingContext2D) {
    return context.canvas.convertToBlob({ type });
  }
  return new Promise<Blob>((resolve) => context.canvas.toBlob((blob) => resolve(blob!), type));
};

/*
 * Saving a stroke is asynchronous, so the user can already be drawing the next one when the layer receives the data.
 * The canvas is then newer than the layer and drawing the layer on it would remove the new stroke. Numbering the
 * captures lets us recognize layer data that the canvas already contains.
 */
const lastCapture = new WeakMap<CanvasBitmapContext, number>();
const lastSyncedCapture = new WeakMap<CanvasBitmapContext, number>();
const captures = new WeakMap<ImageCompressedData, { context: CanvasBitmapContext; id: number }>();

export const captureContext = async (context: CanvasBitmapContext): Promise<ImageCompressed> => {
  const id = (lastCapture.get(context) ?? 0) + 1;
  lastCapture.set(context, id);
  const { width, height } = context.canvas;
  const data = await convertToBlob(context, "image/png");
  captures.set(data, { context, id });
  return { width, height, data };
};

/** Call when the canvas content is replaced, it no longer contains what was captured before. */
const invalidateCaptures = (context: CanvasBitmapContext) => {
  lastSyncedCapture.set(context, lastCapture.get(context) ?? 0);
};

/** Returns true if the data was captured from this canvas and the canvas can be left as it is. */
export const syncWithCapture = (context: CanvasBitmapContext, data: ImageCompressedData) => {
  const capture = captures.get(data);
  // an older capture means going back (undo), the canvas has newer strokes that have to be removed
  if (capture?.context !== context || capture.id <= (lastSyncedCapture.get(context) ?? 0)) {
    return false;
  }
  lastSyncedCapture.set(context, capture.id);
  return true;
};

export const replaceContextContent = (context: CanvasBitmapContext, image: ImageBitmap | null) => {
  invalidateCaptures(context);
  clearContext(context);
  if (image) {
    // a tool can be in the middle of a stroke, e.g. the eraser would make drawImage erase the canvas
    context.save();
    context.globalCompositeOperation = "source-over";
    context.drawImage(image, 0, 0);
    context.restore();
  }
};

export const restoreContextFromCompressed = async (context: CanvasBitmapContext, data: ImageCompressedData | null) => {
  invalidateCaptures(context);
  replaceContextContent(context, data && (await createImageBitmap(data)));
};

export const restoreContextFromUncompressed = (context: CanvasBitmapContext, uncompressed: ImageUncompressed) => {
  context.putImageData(
    new ImageData(
      new Uint8ClampedArray(ensureArrayBuffer(uncompressed.data.buffer)),
      uncompressed.width,
      uncompressed.height,
    ),
    0,
    0,
  );
};

export const drawTransformedImage = (
  context: CanvasBitmapContext,
  boundingBox: BoundingBox,
  image: CanvasImageSource,
) => {
  const { x, y, width, height } = boundingBox;
  const { width: canvasWidth, height: canvasHeight } = context.canvas;
  const flipHorizontal = width < 0;
  const flipVertical = height < 0;
  context.save();
  context.translate(flipHorizontal ? canvasWidth : 0, flipVertical ? canvasHeight : 0);
  context.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1);
  context.drawImage(
    image,
    flipHorizontal ? canvasWidth - x : x,
    flipVertical ? canvasHeight - y : y,
    Math.abs(width),
    Math.abs(height),
  );
  context.restore();
};
