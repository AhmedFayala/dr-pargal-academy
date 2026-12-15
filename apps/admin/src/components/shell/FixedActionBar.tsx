import type { ReactNode } from "react";
import { useOverlayOpen } from "../../providers/OverlayProvider";
import { Button } from "../ui/Button";

/**
 * FixedActionBar (#36, R-6). A fixed, labelled primary action that sits above the
 * bottom bar on the four sections whose primary action creates a record repeatedly
 * (approval §3.6). The label is always visible — it is not a floating icon — and it
 * is removed from the flow while a modal or the More sheet is open, so no section
 * ever shows two primary actions (M-1). Above 768 px the CSS hides it and the same
 * action is the ordinary page-header button.
 */
export function FixedActionBar({
  label,
  onClick,
  loading = false,
  disabled = false,
}: {
  label: string;
  onClick(): void;
  loading?: boolean;
  disabled?: boolean;
}): ReactNode {
  const overlayOpen = useOverlayOpen();
  if (overlayOpen) return null;

  return (
    <div className="fixed-action">
      <Button block onClick={onClick} loading={loading} disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}
