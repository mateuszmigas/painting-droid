import { type RefObject, useEffect, useRef } from "react";
import type { CanvasLayer } from "@/canvas/canvasState";
import { useCanvasContextStore } from "@/contexts/canvasContextStore";
import { features } from "@/features";
import { replaceContextContent, syncWithCapture } from "@/utils/canvas";
import type { CanvasBitmapContext } from "@/utils/common";

const restoreLayers = async (
  contextStack: CanvasBitmapContext[],
  layers: CanvasLayer[],
  isCancelled: () => boolean,
) => {
  const canvasOperations = await Promise.all(
    layers.map(async ({ visible, data }, index) => {
      const context = contextStack[index];
      if (visible && data && syncWithCapture(context, data)) {
        return () => {};
      }
      const image = visible && data ? await createImageBitmap(data) : null;
      return () => replaceContextContent(context, image);
    }),
  );

  if (isCancelled()) {
    return false;
  }

  //run all operations together to avoid flickering
  for (const operation of canvasOperations) {
    operation();
  }
  return true;
};

export const useSyncCanvasWithLayers = (
  canvasStackRef: RefObject<HTMLCanvasElement[]>,
  layers: CanvasLayer[],
  activeLayerIndex: number,
) => {
  const { setBitmapContext } = useCanvasContextStore();
  const contextsMap = useRef(new WeakMap<HTMLCanvasElement, CanvasBitmapContext>());

  useEffect(() => {
    if (!canvasStackRef.current) {
      return;
    }

    const stackContexts = canvasStackRef.current.map((element: HTMLCanvasElement) => {
      if (!contextsMap.current.has(element)) {
        contextsMap.current.set(
          element,
          features.offscreenCanvas ? element.transferControlToOffscreen().getContext("2d")! : element.getContext("2d")!,
        );
      }
      return contextsMap.current.get(element)!;
    });

    let isCancelled = false;
    restoreLayers(stackContexts, layers, () => isCancelled).then(
      (restored) => restored && setBitmapContext(stackContexts[activeLayerIndex]),
    );

    return () => {
      isCancelled = true;
    };
  }, [layers, activeLayerIndex, canvasStackRef, setBitmapContext]);
};
