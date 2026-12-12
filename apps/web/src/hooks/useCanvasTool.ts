import { type RefObject, useEffect, useRef } from "react";
import { type CanvasToolId, canvasToolsMetadata } from "@/tools";
import type { CanvasTool } from "@/tools/canvasTool";
import { ShapeTransformTool } from "@/tools/shapeTransformTool";
import type { CanvasContext, Position } from "@/utils/common";
import { subscribeToPointerEvents } from "@/utils/manipulation/pointerEvents";
import { useStableCallback } from ".";
import { useCanvasToolHandlers } from "./useCanvasToolHandlers";

export const useCanvasTool = (
  elementRef: RefObject<HTMLElement>,
  toolId: CanvasToolId | null,
  toolSettings: Record<string, unknown>,
  screenToCanvasConverter: (position: Position) => Position,
  context: CanvasContext,
  enable: boolean,
) => {
  const toolRef = useRef<CanvasTool<unknown> | null>(null);
  const previousToolId = useRef<CanvasToolId | null>(null);
  const isDrawingRef = useRef(false);
  const pendingSettingsRef = useRef<Record<string, unknown> | null>(null);
  const hoverPositionRef = useRef<Position | null>(null);
  const toolHandlers = useCanvasToolHandlers();
  const screenToCanvasConverterStable = useStableCallback(screenToCanvasConverter);

  const configureTool = useStableCallback((settings: Record<string, unknown>) => {
    toolRef.current?.configure(settings);

    // Redraw the tool cursor, settings can change without moving the pointer
    if (hoverPositionRef.current) {
      toolRef.current?.processEvent({
        type: "pointerMove",
        canvasPosition: screenToCanvasConverterStable(hoverPositionRef.current),
        screenPosition: hoverPositionRef.current,
      });
    }
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: toolSettings is handled in next useEffect
  useEffect(() => {
    if (!elementRef.current || toolId === null || context.bitmap === null || context.vector === null || !enable) {
      return;
    }

    const element = elementRef.current;
    const shapeTransformTool = new ShapeTransformTool(context.vector, () => toolHandlers.getActiveShape());
    const drawTool: CanvasTool<unknown> = canvasToolsMetadata[toolId].create({
      bitmap: context.bitmap,
      vector: context.vector,
    });
    drawTool.configure(toolSettings as never);
    drawTool.onCommit((result) => toolHandlers.toolCommit(toolId, result));
    toolRef.current = drawTool;

    const reset = () => {
      drawTool.reset();
      shapeTransformTool.reset();
    };

    const onPointerDown = (screenPosition: Position) => {
      const canvasPosition = screenToCanvasConverterStable(screenPosition);

      if (shapeTransformTool.beginTransform(canvasPosition, screenPosition)) {
        shapeTransformTool.stepTransform(canvasPosition);
      } else {
        if (toolHandlers.getActiveShape()) {
          toolHandlers.resolveActiveShape();
        } else {
          isDrawingRef.current = true;
          drawTool.processEvent({
            type: "pointerDown",
            canvasPosition,
            screenPosition,
          });
        }
      }
    };

    const onPointerMove = (screenPosition: Position) => {
      hoverPositionRef.current = screenPosition;
      const canvasPosition = screenToCanvasConverterStable(screenPosition);

      if (shapeTransformTool.isTransforming()) {
        shapeTransformTool.stepTransform(canvasPosition);
      } else {
        drawTool.processEvent({
          type: "pointerMove",
          canvasPosition,
          screenPosition,
        });
      }
    };

    const onPointerUp = (screenPosition: Position) => {
      const canvasPosition = screenToCanvasConverterStable(screenPosition);

      if (shapeTransformTool.isTransforming()) {
        const result = shapeTransformTool.commitTransform();
        if (result) {
          toolHandlers.transformShape(result);
        }
      } else {
        drawTool.processEvent({
          type: "pointerUp",
          canvasPosition,
          screenPosition,
        });
      }

      isDrawingRef.current = false;
      if (pendingSettingsRef.current) {
        configureTool(pendingSettingsRef.current);
        pendingSettingsRef.current = null;
      }
    };

    const onPointerLeave = () => {
      hoverPositionRef.current = null;
      if (!shapeTransformTool.isTransforming()) {
        drawTool.processEvent({ type: "pointerLeave" });
      }
    };

    const keyDownHandler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        reset();
        toolHandlers.toolDiscard();
      }
      if (event.key === "Enter") {
        toolHandlers.resolveActiveShape();
      }
    };

    const unsubscribeManipulationEvents = subscribeToPointerEvents(
      element,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerLeave,
    );

    document.addEventListener("keydown", keyDownHandler);

    return () => {
      reset();
      isDrawingRef.current = false;
      pendingSettingsRef.current = null;
      document.removeEventListener("keydown", keyDownHandler);
      unsubscribeManipulationEvents();
    };
  }, [toolId, toolHandlers, elementRef, context.bitmap, context.vector, screenToCanvasConverterStable, enable]);

  useEffect(() => {
    if (toolId === previousToolId.current) {
      // Settings changed during a stroke (e.g. with a shortcut) apply to the next one
      if (isDrawingRef.current) {
        pendingSettingsRef.current = toolSettings;
      } else {
        configureTool(toolSettings);
      }
    }
    previousToolId.current = toolId;
  }, [toolSettings, toolId, configureTool]);
};
