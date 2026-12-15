import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLocale } from "./LocaleProvider";
import { Toast, type ToastTone } from "../components/ui/Toast";

type ToastItem = { id: string; message: string; tone: ToastTone };

type ToastValue = {
  push(message: string, tone?: ToastTone): void;
};

const ToastContext = createContext<ToastValue | null>(null);

/** Five seconds on screen (D1 §8); a second toast does not cancel the first. */
const TOAST_MS = 5_000;

export function ToastProvider({ children }: { children: ReactNode }): ReactNode {
  const { t } = useLocale();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string): void => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = "info"): void => {
      const id = crypto.randomUUID();
      setToasts((current) => [...current, { id, message, tone }]);
      window.setTimeout(() => dismiss(id), TOAST_MS);
    },
    [dismiss],
  );

  const value = useMemo<ToastValue>(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" role="region" aria-live="polite" aria-label={t("toast.region")}>
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            tone={toast.tone}
            message={toast.message}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => dismiss(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastValue {
  const value = useContext(ToastContext);
  if (value === null) throw new Error("toast_used_outside_provider");
  return value;
}
