import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  addMonths,
  isoOf,
  monthGrid,
  monthLabel,
  parseIso,
  weekStartForLocale,
  weekdayLabels,
  type YearMonth,
} from "../../lib/date-grid";
import { toIsoDate } from "../../lib/dates";
import { formatCount, formatInputDate, formatPlainDate } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";
import { IconButton } from "./Button";

/**
 * The in-system date control (ADR-0028 §4). A native `<input type="date">` renders
 * its picker in the browser's language and theme, which the product cannot own, so
 * the visible field is a button that opens a token-styled dialog: a localized month
 * heading, the locale's week start and narrow weekday labels, and one button per day
 * with the page's numbering system. Dates after `max` are disabled; Arrow keys move
 * by day/week, PageUp/PageDown by month, Home/End to the week's ends.
 */
export function DateField({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: string;
  max?: string;
  onChange(next: string): void;
}): ReactNode {
  const { t, locale } = useLocale();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const displayRef = useRef<HTMLButtonElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const labelId = useId();
  const valueId = useId();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ left: number; top: number; width: number } | null>(null);
  const today = toIsoDate(new Date());
  const parsed = parseIso(value) ?? parseIso(today) ?? { year: 2026, month: 0, day: 1 };
  const [view, setView] = useState<YearMonth>({ year: parsed.year, month: parsed.month });

  const weekStart = weekStartForLocale(locale);
  const cells = monthGrid(view.year, view.month, weekStart);
  const weekdays = weekdayLabels(locale, weekStart);

  useEffect(() => {
    if (!open) return;
    const current = parseIso(value);
    if (current !== null) setView({ year: current.year, month: current.month });
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current === null) return;
      if (event.target instanceof Node && rootRef.current.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector<HTMLButtonElement>(`[data-date="${value}"]:not(:disabled)`)
        ?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, value, view.year, view.month]);

  const close = (): void => {
    setOpen(false);
    displayRef.current?.focus();
  };

  /** A fixed popover clamped to the viewport: a 320 px field can sit anywhere. */
  const openAt = (): void => {
    const rect = displayRef.current?.getBoundingClientRect();
    if (rect === undefined) return;
    const width = Math.min(320, window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
    const below = rect.bottom + 4;
    const top = below + 360 > window.innerHeight ? Math.max(8, rect.top - 364) : below;
    setAnchor({ left, top, width });
    setOpen(true);
  };

  const moveFocus = (nextIso: string): void => {
    const next = parseIso(nextIso);
    if (next === null) return;
    if (next.year !== view.year || next.month !== view.month) {
      setView({ year: next.year, month: next.month });
    }
    window.requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector<HTMLButtonElement>(`[data-date="${nextIso}"]:not(:disabled)`)
        ?.focus();
    });
  };

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    const iso = active.dataset.date;
    if (iso === undefined) return;
    const direction = gridRef.current === null ? "ltr" : getComputedStyle(gridRef.current).direction;
    const rtl = direction === "rtl";
    let delta = 0;
    if (event.key === "ArrowRight") delta = rtl ? -1 : 1;
    else if (event.key === "ArrowLeft") delta = rtl ? 1 : -1;
    else if (event.key === "ArrowUp") delta = -7;
    else if (event.key === "ArrowDown") delta = 7;
    else if (event.key === "PageUp") delta = -28;
    else if (event.key === "PageDown") delta = 28;
    else if (event.key === "Home") {
      event.preventDefault();
      const date = new Date(`${iso}T00:00:00Z`);
      moveFocus(
        isoOf(
          date.getUTCFullYear(),
          date.getUTCMonth(),
          date.getUTCDate() - date.getUTCDay() + weekStart,
        ),
      );
      return;
    } else if (event.key === "End") {
      event.preventDefault();
      const date = new Date(`${iso}T00:00:00Z`);
      moveFocus(
        isoOf(
          date.getUTCFullYear(),
          date.getUTCMonth(),
          date.getUTCDate() - date.getUTCDay() + weekStart + 6,
        ),
      );
      return;
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    } else {
      return;
    }
    event.preventDefault();
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + delta);
    moveFocus(date.toISOString().slice(0, 10));
  };

  const choose = (iso: string): void => {
    onChange(iso);
    close();
  };

  return (
    <div className="field datefield" ref={rootRef}>
      <span className="field__label" id={labelId}>
        {label}
      </span>
      <button
        ref={displayRef}
        type="button"
        className="datefield__display"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${valueId}`}
        onClick={() => {
          if (open) setOpen(false);
          else openAt();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openAt();
          }
        }}
      >
        <Icon name="calendar" size={16} />
        <span id={valueId}>{formatInputDate(locale, value)}</span>
      </button>

      {open ? (
        <div
          className="datefield__popover"
          role="dialog"
          aria-label={label}
          style={
            anchor === null
              ? undefined
              : { left: `${anchor.left}px`, top: `${anchor.top}px`, width: `${anchor.width}px` }
          }
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          }}
        >
          <div className="datefield__head">
            <IconButton
              icon="chevron-start"
              label={t("date.previousMonth")}
              tone="quiet"
              className="datefield__nav"
              onClick={() => setView((current) => addMonths(current.year, current.month, -1))}
            />
            <p className="datefield__month" aria-live="polite">
              {monthLabel(locale, view.year, view.month)}
            </p>
            <IconButton
              icon="chevron-end"
              label={t("date.nextMonth")}
              tone="quiet"
              className="datefield__nav"
              onClick={() => setView((current) => addMonths(current.year, current.month, 1))}
            />
          </div>
          <div className="datefield__weekdays" aria-hidden="true">
            {weekdays.map((weekday, index) => (
              <span className="datefield__weekday" key={`${weekday}-${index}`}>
                {weekday}
              </span>
            ))}
          </div>
          <div className="datefield__grid" ref={gridRef} role="group" onKeyDown={onGridKeyDown}>
            {cells.map((cell) => {
              const disabled = max !== undefined && cell.iso > max;
              const selected = cell.iso === value;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={[
                    "datefield__day",
                    cell.inMonth ? null : "datefield__day--outside",
                    selected ? "datefield__day--selected" : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-date={cell.iso}
                  aria-label={formatPlainDate(locale, cell.iso)}
                  aria-pressed={selected}
                  aria-current={cell.iso === today ? "date" : undefined}
                  disabled={disabled}
                  onClick={() => choose(cell.iso)}
                >
                  {formatCount(locale, cell.day)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
