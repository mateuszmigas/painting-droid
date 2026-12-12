import { useEffect, useMemo } from "react";
import { type CommandId, commands, type ExecuteCommand } from "@/commands";
import { isTypingArea } from "@/utils/keyboardEventTarget";
import { eventToKeyGesture, hasCommandModifier, keyGestureToString } from "@/utils/keyGesture";

export const useGlobalKeyboardHandler = (executeCommand: ExecuteCommand) => {
  const commandByKeyGesture = useMemo(() => {
    return Object.values(commands).reduce((map, command) => {
      if (command.defaultKeyGesture) {
        map.set(keyGestureToString(command.defaultKeyGesture), command.id);
      }
      if (command.alternativeKeyGesture) {
        map.set(keyGestureToString(command.alternativeKeyGesture), command.id);
      }
      return map;
    }, new Map<string, CommandId>());
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const keyGesture = eventToKeyGesture(e);

      if (!hasCommandModifier(keyGesture) && isTypingArea(e.target)) {
        return;
      }

      const keyGestureString = keyGestureToString(keyGesture);
      const commandId = commandByKeyGesture.get(keyGestureString);

      if (commandId) {
        executeCommand(commandId as never);
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", handler);

    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, [executeCommand, commandByKeyGesture]);
};
