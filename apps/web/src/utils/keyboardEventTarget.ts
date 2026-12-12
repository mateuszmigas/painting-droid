const typingAreaSelector = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='dialog']";

/** Text fields, and everything inside dialogs and popups (including the chat), where plain keys must not trigger commands */
export const isTypingArea = (target: EventTarget | null) =>
  target instanceof Element && target.closest(typingAreaSelector) !== null;
