import type { CanvasShape } from "@/canvas/canvasState";
import { drawTransformedImage } from "./canvas";
import { ColorProcessor } from "./colorProcessor";
import type { CanvasBitmapContext } from "./common";
import { normalizeBoundingBox } from "./geometry";
import { ImageProcessor } from "./imageProcessor";
import { assertNever } from "./typeGuards";

const rasterizeRectangle = (context: CanvasBitmapContext, shape: Extract<CanvasShape, { type: "drawn-rectangle" }>) => {
  const { x, y, width, height } = normalizeBoundingBox(shape.boundingBox);
  const { fill, stroke } = shape;
  const { color, width: strokeWidth } = stroke;
  context.fillStyle = ColorProcessor.fromRgba(fill).toRgbaString();
  context.strokeStyle = ColorProcessor.fromRgba(color).toRgbaString();
  context.lineWidth = strokeWidth;
  context.fillRect(x, y, width, height);
  context.strokeRect(x, y, width, height);
};

const rasterizeEllipse = (context: CanvasBitmapContext, shape: Extract<CanvasShape, { type: "drawn-ellipse" }>) => {
  const { x, y, width, height } = normalizeBoundingBox(shape.boundingBox);
  const { fill, stroke } = shape;
  const { color, width: strokeWidth } = stroke;
  context.fillStyle = ColorProcessor.fromRgba(fill).toRgbaString();
  context.strokeStyle = ColorProcessor.fromRgba(color).toRgbaString();
  context.lineWidth = strokeWidth;
  context.beginPath();
  context.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  context.closePath();
  context.fill();
  context.stroke();
};

export const rasterizeShape = async (context: CanvasBitmapContext, shape: CanvasShape) => {
  if (shape.capturedArea) {
    const capturedAreaContext = await ImageProcessor.fromCompressedData(shape.capturedArea.data).toContext();

    drawTransformedImage(context, shape.boundingBox, capturedAreaContext.canvas);
  }

  switch (shape.type) {
    case "captured-rectangle":
    case "captured-area":
    case "generated-image":
    case "dropped-image":
      break;
    case "drawn-rectangle":
      rasterizeRectangle(context, shape);
      break;
    case "drawn-ellipse":
      rasterizeEllipse(context, shape);
      break;
    default:
      assertNever(shape);
  }
};

export const eraseCapturedArea = async (context: CanvasBitmapContext, shape: CanvasShape) => {
  if (shape.type !== "captured-area") {
    const { x, y, width, height } = shape.boundingBox;
    context.clearRect(x, y, width, height);
    return;
  }

  // captured-area can have any shape, so only the pixels it contains are erased, not the whole bounding box
  const maskContext = await ImageProcessor.fromCompressedData(shape.capturedArea.data)
    .useContext(async (context) => {
      const { width, height } = context.canvas;
      const imageData = context.getImageData(0, 0, width, height);
      for (let i = 3; i < imageData.data.length; i += 4) {
        // semi-transparent pixels have to be erased completely
        imageData.data[i] = imageData.data[i] > 0 ? 255 : 0;
      }
      context.putImageData(imageData, 0, 0);
    })
    .toContext();

  context.save();
  context.globalCompositeOperation = "destination-out";
  drawTransformedImage(context, shape.boundingBox, maskContext.canvas);
  context.restore();
};
