import { createContext, useContext } from "react";

export type Insets = { top: number; bottom: number; left: number; right: number };

const DEFAULT_INSETS: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

const InsetsContext = createContext<Insets>(DEFAULT_INSETS);

export const InsetsProvider = InsetsContext.Provider;

export function useInsets(): Insets {
  return useContext(InsetsContext);
}
