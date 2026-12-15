import type { ReactNode } from "react";

/**
 * Card and Panel (inventory #14, #15). Content surfaces are never glass (D1 §5.2):
 * a card is `surface` with a `border` edge, and only the shell, modals and the
 * sign-in card carry material.
 */
export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}): ReactNode {
  const classes = ["card", padded ? "card--padded" : null, className].filter(Boolean).join(" ");
  return <div className={classes}>{children}</div>;
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}): ReactNode {
  const classes = ["panel", className].filter(Boolean).join(" ");
  return (
    <section className={classes} aria-label={title}>
      <PanelHeader title={title} action={action} />
      <div className="panel__body">{children}</div>
    </section>
  );
}

export function PanelHeader({ title, action }: { title: string; action?: ReactNode }): ReactNode {
  return (
    <header className="panel__header">
      <h2 className="panel__title">{title}</h2>
      {action === undefined ? null : <div className="panel__action">{action}</div>}
    </header>
  );
}
