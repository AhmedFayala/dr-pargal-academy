import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon, type IconName } from "../icons";
import { Button } from "./Button";

/**
 * TextField (#27), Select (#29), SearchField (#6), ChoiceControl (#30) and OtpField
 * (#28). Every control is 48 px high with a 14 radius; the invalid state changes the
 * boundary to `danger` and adds an icon plus text, never colour alone (D1 §7.1).
 */

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id" | "size"> & {
  label: string;
  hint?: string;
  error?: string;
  icon?: IconName;
  trailing?: ReactNode;
  id?: string;
  fieldClassName?: string;
};

export function Input({
  label,
  hint,
  error,
  icon,
  trailing,
  id,
  fieldClassName,
  ...rest
}: InputProps): ReactNode {
  const generated = useId();
  const inputId = id ?? generated;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint === undefined ? null : hintId, error === undefined ? null : errorId]
    .filter(Boolean)
    .join(" ");
  const classes = ["field", fieldClassName].filter(Boolean).join(" ");

  return (
    <div className={classes}>
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <div
        className={[
          "field__control",
          icon === undefined ? null : "field__control--with-icon",
          error === undefined ? null : "field__control--invalid",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {icon === undefined ? null : (
          <span className="field__icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
        <input
          {...rest}
          id={inputId}
          className="input"
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy === "" ? undefined : describedBy}
        />
        {trailing === undefined ? null : <span className="field__trailing">{trailing}</span>}
      </div>
      {hint === undefined ? null : (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      )}
      {error === undefined ? null : (
        <p className="field__error" id={errorId}>
          <Icon name="alert" size={12} />
          {error}
        </p>
      )}
    </div>
  );
}

export type SelectOption = { value: string; label: string };

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "className" | "id" | "size"> & {
  label: string;
  options: SelectOption[];
  error?: string;
  id?: string;
  fieldClassName?: string;
};

export function Select({
  label,
  options,
  error,
  id,
  fieldClassName,
  ...rest
}: SelectProps): ReactNode {
  const generated = useId();
  const selectId = id ?? generated;
  const errorId = `${selectId}-error`;
  const classes = ["field", fieldClassName].filter(Boolean).join(" ");

  return (
    <div className={classes}>
      <label className="field__label" htmlFor={selectId}>
        {label}
      </label>
      <div
        className={["field__control", error === undefined ? null : "field__control--invalid"]
          .filter(Boolean)
          .join(" ")}
      >
        <select
          {...rest}
          id={selectId}
          className="select"
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : errorId}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} dir="auto">
              {option.label}
            </option>
          ))}
        </select>
        <span className="field__icon field__icon--end" aria-hidden="true">
          <Icon name="chevron-down" size={16} />
        </span>
      </div>
      {error === undefined ? null : (
        <p className="field__error" id={errorId}>
          <Icon name="alert" size={12} />
          {error}
        </p>
      )}
    </div>
  );
}

export function SearchField({
  label,
  placeholder,
  value,
  onChange,
  onClear,
  clearLabel,
  loading = false,
  disabled = false,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange(next: string): void;
  onClear: () => void;
  clearLabel: string;
  loading?: boolean;
  disabled?: boolean;
}): ReactNode {
  return (
    <div className={["search", loading ? "search--loading" : null].filter(Boolean).join(" ")}>
      <span className="search__icon" aria-hidden="true">
        <Icon name="search" size={16} />
      </span>
      <input
        className="search__input"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        aria-busy={loading ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {value === "" ? null : (
        <button type="button" className="search__clear" onClick={onClear} aria-label={clearLabel}>
          <Icon name="close" size={14} />
        </button>
      )}
      {loading ? <span className="search__spinner" aria-hidden="true" /> : null}
    </div>
  );
}

export type ChoiceKind = "checkbox" | "radio" | "switch";

export function ChoiceControl({
  kind = "checkbox",
  name,
  value,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  kind?: ChoiceKind;
  name?: string;
  value?: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange(next: boolean): void;
}): ReactNode {
  const id = useId();
  const descriptionId = `${id}-description`;
  return (
    <div className={["choice", disabled ? "choice--disabled" : null].filter(Boolean).join(" ")}>
      <input
        id={id}
        className={`choice__input choice__input--${kind}`}
        type={kind === "switch" ? "checkbox" : kind}
        role={kind === "switch" ? "switch" : undefined}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        aria-describedby={description === undefined ? undefined : descriptionId}
        onChange={(event) => onChange(event.target.checked)}
      />
      <label className="choice__label" htmlFor={id}>
        <span className="choice__text">{label}</span>
        {description === undefined ? null : (
          <span className="choice__description" id={descriptionId}>
            {description}
          </span>
        )}
      </label>
    </div>
  );
}

/**
 * Six cells, one digit each; the group is LTR even on an RTL page because the digits
 * of a code are a machine sequence, not prose (D1 §4.2 bidi rule).
 */
export function OtpField({
  label,
  value,
  onChange,
  invalid = false,
  disabled = false,
  error,
  length = 6,
}: {
  label: string;
  value: string;
  onChange(next: string): void;
  invalid?: boolean;
  disabled?: boolean;
  error?: string;
  length?: number;
}): ReactNode {
  const { t } = useLocale();
  const id = useId();
  const errorId = `${id}-error`;
  const cells = useRef<Array<HTMLInputElement | null>>([]);
  const [pasteError, setPasteError] = useState<string | undefined>(undefined);

  /*
   * The cells are driven by the DOM, not by a React array. A six-cell code is filled
   * faster than React commits: reading the value from state would drop every keystroke
   * that arrived before the previous render, which is exactly how a code gets a digit
   * short. Reading the cells from the DOM makes each keystroke authoritative.
   */
  const report = (): void => {
    onChange(cells.current.map((cell) => cell?.value ?? "").join("").slice(0, length));
  };

  const applyDigits = (digits: string): void => {
    cells.current.forEach((cell, position) => {
      if (cell !== null) cell.value = digits[position] ?? "";
    });
    focusCell(Math.min(digits.length, length - 1));
    report();
  };

  /**
   * Reads the clipboard once, in memory, for the six-digit confirmation code. The
   * clipboard is never written, the code is never logged and nothing is stored; a
   * denied or unsupported clipboard and content that is not exactly `length` digits
   * each produce a localized message instead of a partial fill.
   */
  const pasteFromClipboard = async (): Promise<void> => {
    setPasteError(undefined);
    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (clipboard === undefined || typeof clipboard.readText !== "function") {
      setPasteError(t("auth.code.paste.denied"));
      return;
    }
    let text = "";
    try {
      text = await clipboard.readText();
    } catch {
      setPasteError(t("auth.code.paste.denied"));
      return;
    }
    const digits = (typeof text === "string" ? text : "").replace(/\D/g, "");
    if (digits.length !== length) {
      setPasteError(t("auth.code.paste.invalid"));
      return;
    }
    applyDigits(digits);
  };

  useEffect(() => {
    const joined = cells.current.map((cell) => cell?.value ?? "").join("");
    if (joined === value) return;
    cells.current.forEach((cell, index) => {
      if (cell === null) return;
      cell.value = value[index] ?? "";
    });
  }, [value]);

  const focusCell = (index: number): void => {
    const cell = cells.current[index];
    if (cell !== null && cell !== undefined) cell.focus();
  };

  const onKeyDown = (index: number) => (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Backspace") {
      if (event.currentTarget.value === "" && index > 0) {
        event.preventDefault();
        const previous = cells.current[index - 1];
        if (previous !== null && previous !== undefined) {
          previous.value = "";
          previous.focus();
          report();
        }
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusCell(index - 1);
    }
    if (event.key === "ArrowRight" && index < length - 1) {
      event.preventDefault();
      focusCell(index + 1);
    }
  };

  return (
    <div className="field">
      <span className="field__label" id={`${id}-label`}>
        {label}
      </span>
      <div
        className={["otp", invalid ? "otp--invalid" : null].filter(Boolean).join(" ")}
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={error === undefined ? undefined : errorId}
        dir="ltr"
      >
        {Array.from({ length }, (_, index) => (
          <input
            key={index}
            className="otp__cell"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            defaultValue=""
            disabled={disabled}
            aria-label={`${label} ${index + 1}`}
            aria-invalid={invalid ? true : undefined}
            ref={(node) => {
              cells.current[index] = node;
            }}
            onKeyDown={onKeyDown(index)}
            onChange={(event) => {
              const digit = event.currentTarget.value.replace(/\D/g, "").slice(-1);
              event.currentTarget.value = digit;
              setPasteError(undefined);
              report();
              if (digit !== "" && index < length - 1) focusCell(index + 1);
            }}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
              if (text === "") return;
              event.preventDefault();
              setPasteError(undefined);
              applyDigits(text);
            }}
          />
        ))}
      </div>
      <Button
        variant="secondary"
        block
        className="otp__paste"
        disabled={disabled}
        onClick={() => {
          void pasteFromClipboard();
        }}
      >
        {t("auth.code.paste")}
      </Button>
      {pasteError === undefined ? null : (
        <p className="field__error otp__paste-error" role="alert">
          {pasteError}
        </p>
      )}
      {error === undefined ? null : (
        <p className="field__error" id={errorId}>
          <Icon name="alert" size={12} />
          {error}
        </p>
      )}
    </div>
  );
}
