import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * One count of open overlay layers. D1 §5.3 caps the dashboard at two visible
 * blurred surfaces: when a modal, drawer or sheet opens over the desktop shell the
 * sidebar's blur is suppressed, so the overlay is the second surface and never a
 * third. The shell also hides the fixed mobile action while any layer is open.
 */
type OverlayControls = {
  count: number;
  register(): void;
  unregister(): void;
};

const OverlayContext = createContext<OverlayControls | null>(null);

export function OverlayProvider({ children }: { children: ReactNode }): ReactNode {
  const [count, setCount] = useState(0);

  const register = useCallback((): void => setCount((current) => current + 1), []);
  const unregister = useCallback((): void => setCount((current) => Math.max(0, current - 1)), []);

  const value = useMemo<OverlayControls>(
    () => ({ count, register, unregister }),
    [count, register, unregister],
  );

  return <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>;
}

export function useOverlayControls(): OverlayControls {
  const value = useContext(OverlayContext);
  if (value === null) throw new Error("overlay_used_outside_provider");
  return value;
}

/** True while at least one modal, drawer or sheet is open. */
export function useOverlayOpen(): boolean {
  return useOverlayControls().count > 0;
}

/** Registers one layer for as long as `open` is true, and locks background scroll. */
export function useOverlayLayer(open: boolean): void {
  const { register, unregister } = useOverlayControls();

  useEffect(() => {
    if (!open) return;
    register();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      unregister();
    };
  }, [open, register, unregister]);
}
