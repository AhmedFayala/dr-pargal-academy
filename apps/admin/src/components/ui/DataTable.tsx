import type { ReactNode } from "react";
import { formatCount } from "../../lib/format";
import { useRecordCards } from "../../lib/hooks";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";
import { Button } from "./Button";
import { EmptyState, Skeleton } from "./Feedback";

/**
 * DataTable (#19) and RecordCard (#20). Below 768 px the same record with the same
 * fields renders as a card (D1 §6.3): identity top start, amount top end, plan and
 * method on the meta line, status bottom start, actions bottom end. Only one of the
 * two is in the DOM at a time, so a screen reader never hears a record twice.
 */
export type Column<T> = {
  key: string;
  header: string;
  render(row: T): ReactNode;
  numeric?: boolean;
  /** Shown on the record card's meta line. */
  meta?: boolean;
  sortable?: boolean;
  /** Keeps the header and the cell on one line: dates, amounts and codes that must not wrap. */
  nowrap?: boolean;
  /** Optional class on the header and body cell (column widths, alignment). */
  cellClassName?: string;
  /** The full value as text, used for a title when a cell or card truncates. */
  titleText?: (row: T) => string;
};

export type SortState = { column: string; direction: "asc" | "desc" };

export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  loading = false,
  error,
  empty,
  sort,
  onSort,
  rowActions,
  tableClassName,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey(row: T): string;
  loading?: boolean;
  error?: ReactNode;
  empty?: ReactNode;
  sort?: SortState;
  onSort?(column: string): void;
  rowActions?(row: T): ReactNode;
  /** Extra class on the table element (column layout, fixed widths). */
  tableClassName?: string;
}): ReactNode {
  const { t } = useLocale();
  const recordCards = useRecordCards();

  if (loading) return <Skeleton variant="table" label={t("common.loading")} />;
  if (error !== undefined) return <>{error}</>;
  if (rows.length === 0) {
    return <>{empty ?? <EmptyState title={t("common.empty.title")} body={t("common.empty.body")} />}</>;
  }

  if (recordCards) {
    return (
      <ul className="records">
        {rows.map((row) => {
          const titleColumn = columns[0];
          const amountColumn = columns.find((column) => column.numeric === true);
          const metaColumns = columns.filter(
            (column) => column !== titleColumn && column !== amountColumn && column.meta === true,
          );
          return (
            <li key={rowKey(row)}>
              <RecordCard
                title={titleColumn === undefined ? null : titleColumn.render(row)}
                titleText={titleColumn?.titleText?.(row)}
                amount={amountColumn === undefined ? null : amountColumn.render(row)}
                meta={metaColumns}
                row={row}
                actions={rowActions === undefined ? null : rowActions(row)}
              />
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="table-wrap">
      <table className={["table", tableClassName].filter(Boolean).join(" ")}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => {
              const isSorted = sort?.column === column.key;
              const ariaSort = isSorted ? (sort.direction === "asc" ? "ascending" : "descending") : "none";
              return (
                <th
                  key={column.key}
                  scope="col"
                  data-column={column.key}
                  aria-sort={column.sortable === true ? ariaSort : undefined}
                  className={[
                    column.numeric === true ? "table__cell--numeric" : null,
                    column.numeric === true || column.nowrap === true ? "cell--nowrap" : null,
                    column.cellClassName,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined}
                >
                  {column.sortable === true && onSort !== undefined ? (
                    <button
                      type="button"
                      className="table__sort"
                      onClick={() => onSort(column.key)}
                    >
                      {column.header}
                      <Icon
                        name={isSorted && sort.direction === "asc" ? "chevron-up" : "chevron-down"}
                        size={12}
                      />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
            {rowActions === undefined ? null : <th scope="col" className="table__cell--actions" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  data-column={column.key}
                  {...(column.titleText === undefined ? {} : { title: column.titleText(row) })}
                  className={[
                    column.numeric === true ? "table__cell--numeric" : null,
                    column.numeric === true || column.nowrap === true ? "cell--nowrap" : null,
                    column.cellClassName,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined}
                >
                  {column.render(row)}
                </td>
              ))}
              {rowActions === undefined ? null : (
                <td className="table__cell--actions">{rowActions(row)}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RecordCard<T>({
  title,
  titleText,
  amount,
  meta,
  row,
  actions,
}: {
  title: ReactNode;
  titleText?: string | undefined;
  amount: ReactNode;
  meta: Column<T>[];
  row: T;
  actions: ReactNode;
}): ReactNode {
  return (
    <article className="record">
      <div className="record__head">
        <div className="record__title" title={titleText}>
          {title}
        </div>
        <div className="record__amount">{amount}</div>
      </div>
      {meta.length === 0 ? null : (
        <dl className="record__meta">
          {meta.map((column) => {
            const content = column.render(row);
            const full =
              column.titleText === undefined
                ? typeof content === "string"
                  ? content
                  : undefined
                : column.titleText(row);
            return (
              <div className="record__meta-row" key={column.key}>
                <dt>{column.header}</dt>
                <dd
                  className={column.nowrap === true ? "cell--nowrap" : undefined}
                  title={full}
                >
                  {content}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {actions === null ? null : <div className="record__actions">{actions}</div>}
    </article>
  );
}

/**
 * Pagination (#22): opaque cursors on the API, "page n" in the UI.
 *
 * A cursor list knows the page it is on and whether another page follows; it does
 * not know how many pages exist, so `pages` is optional and, when it is absent, the
 * line reads the page number alone rather than a total the API never sent.
 */
export function Pagination({
  page,
  pages,
  hasNext,
  onChange,
  disabled = false,
}: {
  page: number;
  pages?: number | undefined;
  hasNext?: boolean | undefined;
  onChange(next: number): void;
  disabled?: boolean;
}): ReactNode {
  const { t, locale } = useLocale();
  const pageText = formatCount(locale, page);
  const atEnd = hasNext === undefined ? pages !== undefined && page >= pages : !hasNext;

  return (
    <nav className="pagination" aria-label={t("pagination.label")}>
      <Button
        variant="secondary"
        icon="chevron-start"
        onClick={() => onChange(page - 1)}
        disabled={disabled || page <= 1}
      >
        {t("common.previous")}
      </Button>
      <p className="pagination__info">
        {pages === undefined
          ? t("common.pageNumber", { page: pageText })
          : t("common.page", {
              page: pageText,
              pages: formatCount(locale, pages),
            })}
      </p>
      <Button
        variant="secondary"
        iconEnd="chevron-end"
        onClick={() => onChange(page + 1)}
        disabled={disabled || atEnd}
      >
        {t("common.next")}
      </Button>
    </nav>
  );
}

/** Tabs: a roving list of section views, not a second navigation. */
export function Tabs({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { id: string; label: string }[];
  value: string;
  onChange(id: string): void;
}): ReactNode {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          className={["tab", item.id === value ? "tab--active" : null].filter(Boolean).join(" ")}
          aria-selected={item.id === value}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
