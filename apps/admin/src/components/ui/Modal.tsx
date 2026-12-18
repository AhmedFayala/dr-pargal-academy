import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "../../providers/LocaleProvider";
import { useOverlayLayer } from "../../providers/OverlayProvider";
import { IconButton } from "./Button";

/**
 * Modal (#23) and Drawer (#24), the two glass overlay surfaces (D1 §5.1). The panel
 * is `glass-panel-strong` and its content is opaque; the scrim is solid `overlay`
 * with no blur, so an overlay never becomes a third blurred surface. Escape closes,
 * focus is trapped and restored, and the exit transition keeps the panel mounted for
 * one 160 ms beat (D1 §8).
 */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function usePresence(open: boolean, closeMs: number): { mounted: boolean; closing: boolean } {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, closeMs);
    return () => window.clearTimeout(timer);
  }, [open, mounted, closeMs]);

  return { mounted, closing };
}

function useDialogBehaviour(open: boolean, onClose: () => void, dismissible: boolean) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;
  useOverlayLayer(open);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (dismissibleRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || panel === null) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (firstItem === undefined || lastItem === undefined) return;
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open]);

  return panelRef;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  dismissible = true,
}: {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
  dismissible?: boolean;
}): ReactNode {
  const { t } = useLocale();
  const { mounted, closing } = usePresence(open, 160);
  const panelRef = useDialogBehaviour(open && mounted, onClose, dismissible);
  if (!mounted) return null;

  return createPortal(
    <div className={["overlay-layer", closing ? "overlay-layer--closing" : null].filter(Boolean).join(" ")}>
      <div
        className="scrim"
        onClick={dismissible ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panelRef}
      >
        <header className="modal__header">
          <h2 className="modal__title">{title}</h2>
          <IconButton
            icon="close"
            label={t("common.close")}
            tone="quiet"
            onClick={onClose}
            disabled={!dismissible}
            autoFocus={false}
          />
        </header>
        <div className="modal__body">{children}</div>
        {footer === undefined ? null : <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  title,
  onClose,
  children,
  side = "end",
}: {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
  side?: "start" | "end";
}): ReactNode {
  const { t } = useLocale();
  const { mounted, closing } = usePresence(open, 160);
  const panelRef = useDialogBehaviour(open && mounted, onClose, true);
  if (!mounted) return null;

  return createPortal(
    <div
      className={[
        "overlay-layer",
        closing ? "overlay-layer--closing" : null,
        `overlay-layer--${side}`,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div
        className={`drawer drawer--${side}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panelRef}
      >
        <header className="drawer__header">
          <h2 className="drawer__title">{title}</h2>
          <IconButton
            icon="close"
            label={t("common.close")}
            tone="quiet"
            onClick={onClose}
            autoFocus={false}
          />
        </header>
        <div className="drawer__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
