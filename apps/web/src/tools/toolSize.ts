import type { CustomFieldsSchema } from "@/utils/customFieldsSchema";
import { type CanvasToolId, canvasToolsMetadata } from ".";

/** Moves the tool to its previous/next size option. Returns the same settings if there is nothing to change. */
export const stepToolSize = (
  toolId: CanvasToolId,
  settings: Record<string, unknown>,
  direction: "previous" | "next",
): Record<string, unknown> => {
  const { sizeSettingKey, settingsSchema } = canvasToolsMetadata[toolId];

  if (!sizeSettingKey) {
    return settings;
  }

  const field = (settingsSchema as CustomFieldsSchema)[sizeSettingKey];

  if (field.type !== "option-number") {
    return settings;
  }

  const currentSize = (settings[sizeSettingKey] ?? field.defaultValue) as number;
  const sizes = field.options.map((option) => option.value);
  const candidates =
    direction === "next" ? sizes.filter((size) => size > currentSize) : sizes.filter((size) => size < currentSize);

  if (candidates.length === 0) {
    return settings;
  }

  return { ...settings, [sizeSettingKey]: direction === "next" ? Math.min(...candidates) : Math.max(...candidates) };
};
