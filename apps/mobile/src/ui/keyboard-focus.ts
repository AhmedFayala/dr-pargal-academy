import { createContext, useContext } from "react";

/**
 * Auth-family shell contract: a focused field asks the shell to reveal itself
 * above the IME when the keyboard is already open. Null outside the shell.
 */
export const RevealFocusedFieldContext = createContext<(() => void) | null>(null);

export function useRevealFocusedField(): (() => void) | null {
  return useContext(RevealFocusedFieldContext);
}
