import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { formatInputDate } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";

/**
 * A date field that shows the date in the page language. A native
 * `<input type="date">` renders its value in the browser's locale (US month/day/year
 * and Western digits inside the Arabic dashboard), so the visible control is a
 * read-only text input carrying the locale-formatted date; activating it opens the
 * browser's own date picker on a visually hidden native input, which is what writes
 * the ISO `YYYY-MM-DD` value.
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
  const { locale } = useLocale();
  const inputId = useId();
  const nativeRef = useRef<HTMLInputElement | null>(null);

  const open = (): void => {
    const native = nativeRef.current;
    if (native === null) return;
    try {
      native.showPicker();
    } catch {
      native.focus();
      native.click();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
      event.preventDefault();
      open();
    }
  };

  return (
    <div className="field datefield">
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="field__control field__control--with-icon">
        <span className="field__icon" aria-hidden="true">
          <Icon name="calendar" size={16} />
        </span>
        <input
          id={inputId}
          className="input datefield__display"
          type="text"
          readOnly
          value={formatInputDate(locale, value)}
          onClick={open}
          onKeyDown={onKeyDown}
          aria-haspopup="dialog"
        />
        <input
          ref={nativeRef}
          className="datefield__native"
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          max={max}
          onChange={(event) => {
            if (event.target.value !== "") onChange(event.target.value);
          }}
        />
      </div>
    </div>
  );
}
