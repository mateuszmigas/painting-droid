import { stepToolSize } from "@/tools/toolSize";
import { getTranslations } from "@/translations";
import { createKeyGesture } from "@/utils/keyGesture";
import type { CommandContext } from "./context";
import { createCommand } from "./createCommand";

const translations = getTranslations();

export const command = createCommand({
  id: "decreaseToolSize",
  display: translations.commands.decreaseToolSize,
  defaultKeyGesture: createKeyGesture({ key: "[" }),
  config: { showInPalette: true },
  execute: async (context: CommandContext) => {
    const { selectedToolId, toolSettings, updateToolSettings } = context.stores.tool();
    updateToolSettings(selectedToolId, stepToolSize(selectedToolId, toolSettings[selectedToolId], "previous"));
  },
});
