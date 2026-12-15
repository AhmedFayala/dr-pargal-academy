import type { MessageKey } from "@dr-pargal/i18n";
import type { ReactNode } from "react";
import { useCallback } from "react";
import type { ApiError } from "../../lib/api";
import type { PagedQueryState, QueryState } from "../../lib/query";
import { useLocale } from "../../providers/LocaleProvider";
import { Button } from "../ui/Button";
import { Callout, EmptyState, Skeleton } from "../ui/Feedback";

/**
 * The four states D1 §7 requires of every surface — loading, empty, error, ready —
 * in one place, so no section improvises its own. A refusal always renders the API
 * error envelope's localized message (`error.<CODE>`) with the request id kept for
 * support, never a raw code or a stack.
 */
export function useErrorText(): (error: ApiError) => string {
  const { t } = useLocale();
  return useCallback(
    (error: ApiError) => t(`error.${error.code}` as MessageKey),
    [t],
  );
}

export function ErrorPanel({ error, onRetry }: { error: ApiError; onRetry(): void }): ReactNode {
  const { t } = useLocale();
  return (
    <Callout
      tone="danger"
      title={t("common.error.title")}
      action={
        <Button variant="secondary" icon="retry" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      }
    >
      <p>{t(`error.${error.code}` as MessageKey)}</p>
      {error.requestId === undefined ? null : (
        <p className="mono">{error.requestId}</p>
      )}
    </Callout>
  );
}

export function LoadingPanel(): ReactNode {
  const { t } = useLocale();
  return <Skeleton variant="card" label={t("common.loading")} />;
}

/** A read: skeleton while it is alone, the error panel, then the data. */
export function QueryPanel<T>({
  query,
  children,
}: {
  query: QueryState<T>;
  children: (data: T) => ReactNode;
}): ReactNode {
  const { t } = useLocale();
  if (query.error !== null) return <ErrorPanel error={query.error} onRetry={query.reload} />;
  if (query.data === null) {
    if (query.loading) return <LoadingPanel />;
    return <EmptyState title={t("common.empty.title")} body={t("common.empty.body")} />;
  }
  return <>{children(query.data)}</>;
}

/** The error half of a paginated list; the empty and ready halves are the table's. */
export function ListError<T>({ list }: { list: PagedQueryState<T> }): ReactNode {
  if (list.error === null) return null;
  return <ErrorPanel error={list.error} onRetry={list.reload} />;
}

/**
 * A field the section API does not answer yet. It states the gap where the owner
 * will look for the value instead of showing a plausible number (D1 §11.3), and it
 * is text, not a control.
 */
export function GapNote({ text }: { text: string }): ReactNode {
  const { t } = useLocale();
  return (
    <Callout tone="warning" title={t("common.gap.title")}>
      <p>{text}</p>
    </Callout>
  );
}

export function DefList({
  items,
}: {
  items: { label: string; value: ReactNode }[];
}): ReactNode {
  return (
    <dl className="defs">
      {items.map((item) => (
        <div className="defs__row" key={item.label}>
          <dt className="defs__label">{item.label}</dt>
          <dd className="defs__value">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
