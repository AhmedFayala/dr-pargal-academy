import type { MessageKey } from "@dr-pargal/i18n";
import {
  useEffect,
  useId,
  useImperativeHandle,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { formatCount } from "../../lib/format";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";
import {
  isVerificationLocked,
  normalizeDigits,
  otpReducer,
  parseOtpText,
} from "./otp-core";

/**
 * Integrated confirmation-code component (D1 OtpField #28 redesign).
 *
 * One component owns the label-row paste pill, the six fluid LTR cells, the reserved
 * helper/status line, strict clipboard parsing, the explicit phase machine, and the
 * race-safe auto-submit path shared by /signin step 2, the step-up modal and /enrol.
 */
export type OtpVerifyOutcome =
  | { status: "success" }
  | { status: "invalid_code" }
  | { status: "rate_limited" }
  | { status: "network" }
  | { status: "session_expired" }
  | { status: "rejected" };

export type AutoSubmitGate =
  | { ok: true }
  | { ok: false; focus?: () => void; messageKey?: MessageKey };

export type OtpCodeHandle = {
  submit(): void;
  focusFirst(): void;
};

type Notice = { key: MessageKey; tone: "danger" | "warning"; assertive: boolean };

export type OtpCodeProps = {
  label: string;
  hint: string;
  value: string;
  onChange(next: string): void;
  onVerify(code: string): Promise<OtpVerifyOutcome>;
  onSuccess?(): void;
  onSessionExpired?(): void;
  beforeAutoSubmit?(): AutoSubmitGate;
  length?: number;
  disabled?: boolean;
  ref?: Ref<OtpCodeHandle>;
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function OtpCode({
  label,
  hint,
  value,
  onChange,
  onVerify,
  onSuccess,
  onSessionExpired,
  beforeAutoSubmit,
  length = 6,
  disabled = false,
  ref,
}: OtpCodeProps): ReactNode {
  const { t, locale } = useLocale();
  const id = useId();
  const labelId = `${id}-label`;
  const statusId = `${id}-status`;

  const [phase, dispatch] = useReducer(otpReducer, "idle");
  const [notice, setNotice] = useState<Notice | null>(null);

  const cells = useRef<Array<HTMLInputElement | null>>([]);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLButtonElement | null>(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const readSeqRef = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const propsRef = useRef({
    onChange,
    onVerify,
    onSuccess,
    onSessionExpired,
    beforeAutoSubmit,
    disabled,
    length,
  });
  propsRef.current = {
    onChange,
    onVerify,
    onSuccess,
    onSessionExpired,
    beforeAutoSubmit,
    disabled,
    length,
  };

  const staggerTimer = useRef<number | null>(null);
  const shakeTimer = useRef<number | null>(null);
  const successNotified = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (staggerTimer.current !== null) window.clearTimeout(staggerTimer.current);
      if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
    };
  }, []);

  const currentDigits = (): string =>
    cells.current
      .map((cell) => cell?.value ?? "")
      .join("")
      .slice(0, length);

  const report = (): string => {
    const next = currentDigits();
    propsRef.current.onChange(next);
    return next;
  };

  const focusCell = (index: number): void => {
    const bounded = Math.max(0, Math.min(length - 1, index));
    cells.current[bounded]?.focus();
  };

  const clearCells = (): void => {
    cells.current.forEach((cell) => {
      if (cell !== null) cell.value = "";
    });
    report();
  };

  const applyFull = (digits: string, stagger: boolean): void => {
    cells.current.forEach((cell, index) => {
      if (cell !== null) cell.value = digits[index] ?? "";
    });
    report();
    if (stagger) triggerStagger();
  };

  const applyPartial = (digits: string, startIndex: number): string => {
    let position = startIndex;
    for (const digit of digits) {
      const cell = cells.current[position];
      if (cell !== undefined && cell !== null) cell.value = digit;
      position += 1;
    }
    const joined = report();
    focusCell(Math.min(position, length - 1));
    return joined;
  };

  const triggerStagger = (): void => {
    if (prefersReducedMotion()) return;
    if (staggerTimer.current !== null) window.clearTimeout(staggerTimer.current);
    cells.current.forEach((cell, index) => {
      if (cell === null) return;
      cell.classList.remove("otp__cell--enter");
      cell.style.setProperty("--otp-index", String(index));
    });
    if (groupRef.current !== null) void groupRef.current.offsetWidth;
    cells.current.forEach((cell) => cell?.classList.add("otp__cell--enter"));
    staggerTimer.current = window.setTimeout(() => {
      cells.current.forEach((cell) => cell?.classList.remove("otp__cell--enter"));
      staggerTimer.current = null;
    }, 360);
  };

  const triggerShake = (): void => {
    if (prefersReducedMotion()) return;
    const group = groupRef.current;
    if (group === null) return;
    if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
    group.classList.remove("otp--shake");
    void group.offsetWidth;
    group.classList.add("otp--shake");
    shakeTimer.current = window.setTimeout(() => {
      group.classList.remove("otp--shake");
      shakeTimer.current = null;
    }, 220);
  };

  const userEdited = (): void => {
    readSeqRef.current += 1;
    setNotice(null);
  };

  const runVerification = async (digits: string): Promise<void> => {
    if (propsRef.current.disabled) return;
    if (inFlightRef.current) return;
    if (isVerificationLocked(phaseRef.current)) return;
    if (digits.length !== length) return;

    inFlightRef.current = true;
    successNotified.current = false;
    readSeqRef.current += 1;
    setNotice(null);
    dispatch({ type: "verify_start" });

    let outcome: OtpVerifyOutcome;
    try {
      outcome = await propsRef.current.onVerify(digits);
    } catch {
      outcome = { status: "network" };
    }
    inFlightRef.current = false;
    if (!mountedRef.current) return;

    switch (outcome.status) {
      case "success": {
        dispatch({ type: "verify_success" });
        if (!successNotified.current) {
          successNotified.current = true;
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              if (mountedRef.current) propsRef.current.onSuccess?.();
            });
          });
        }
        break;
      }
      case "invalid_code": {
        clearCells();
        dispatch({ type: "verify_invalid" });
        triggerShake();
        break;
      }
      case "rate_limited": {
        clearCells();
        dispatch({ type: "verify_rate_limited" });
        break;
      }
      case "network": {
        dispatch({ type: "verify_network" });
        break;
      }
      case "session_expired": {
        dispatch({ type: "reset" });
        propsRef.current.onSessionExpired?.();
        break;
      }
      case "rejected": {
        dispatch({
          type: "verify_rejected",
          complete: currentDigits().length === length,
        });
        break;
      }
    }
  };

  const autoSubmit = (digits: string): void => {
    let gate: AutoSubmitGate = { ok: true };
    if (propsRef.current.beforeAutoSubmit !== undefined) {
      try {
        gate = propsRef.current.beforeAutoSubmit();
      } catch {
        gate = { ok: false };
      }
    }
    if (!gate.ok) {
      dispatch({ type: "blocked" });
      if (gate.messageKey !== undefined) {
        setNotice({ key: gate.messageKey, tone: "warning", assertive: false });
      }
      if (gate.focus !== undefined) {
        window.requestAnimationFrame(() => gate.focus?.());
      }
      return;
    }
    void runVerification(digits);
  };

  const submit = (): void => {
    if (propsRef.current.disabled) return;
    if (isVerificationLocked(phaseRef.current) || inFlightRef.current) return;
    const digits = currentDigits();
    if (digits.length !== length) {
      setNotice({ key: "auth.error.code", tone: "danger", assertive: true });
      const firstEmpty = cells.current.findIndex((cell) => (cell?.value ?? "") === "");
      focusCell(firstEmpty === -1 ? length - 1 : firstEmpty);
      return;
    }
    void runVerification(digits);
  };

  useImperativeHandle(
    ref,
    () => ({
      submit,
      focusFirst: () => focusCell(0),
    }),
    [],
  );

  const readClipboard = async (): Promise<void> => {
    if (propsRef.current.disabled) return;
    if (phaseRef.current === "reading" || isVerificationLocked(phaseRef.current)) return;
    if (inFlightRef.current) return;

    userEdited();
    const seq = readSeqRef.current;
    dispatch({ type: "read_start" });

    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (clipboard === undefined || typeof clipboard.readText !== "function") {
      if (seq === readSeqRef.current && mountedRef.current) dispatch({ type: "clipboard_denied" });
      return;
    }
    let text = "";
    try {
      text = await clipboard.readText();
    } catch {
      if (seq === readSeqRef.current && mountedRef.current) dispatch({ type: "clipboard_denied" });
      return;
    }
    if (seq !== readSeqRef.current || !mountedRef.current) return;

    const parsed = parseOtpText(typeof text === "string" ? text : "", length);
    if (parsed.kind !== "full") {
      dispatch({ type: "clipboard_invalid" });
      return;
    }
    applyFull(parsed.digits, true);
    autoSubmit(parsed.digits);
  };

  const onCellChange =
    (index: number) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      if (propsRef.current.disabled || isVerificationLocked(phaseRef.current)) return;
      userEdited();
      const cell = event.currentTarget;
      const raw = cell.value;
      const trimmed = raw.trim();

      if (trimmed === "") {
        cell.value = "";
        const joined = report();
        dispatch({ type: "edit", complete: joined.length === length });
        return;
      }

      const parsed = parseOtpText(raw, length);
      if (parsed.kind === "full") {
        cell.value = "";
        applyFull(parsed.digits, true);
        autoSubmit(parsed.digits);
        return;
      }

      // Letters or unrelated text typed/pasted into a cell are rejected, not stripped.
      if (!/^[0-9 -]+$/.test(normalizeDigits(raw))) {
        cell.value = "";
        const joined = report();
        dispatch({ type: "edit", complete: joined.length === length });
        return;
      }

      const digits = normalizeDigits(raw).replace(/[^0-9]/g, "");
      if (digits.length === 0) {
        cell.value = "";
        const joined = report();
        dispatch({ type: "edit", complete: joined.length === length });
        return;
      }

      if (digits.length > 1) {
        cell.value = "";
        const joined = applyPartial(digits, index);
        dispatch({ type: "edit", complete: joined.length === length });
        return;
      }

      cell.value = digits;
      const joined = report();
      dispatch({ type: "edit", complete: joined.length === length });
      if (index < length - 1) focusCell(index + 1);
    };

  const onCellKeyDown =
    (index: number) =>
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (propsRef.current.disabled || isVerificationLocked(phaseRef.current)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const cell = cells.current[index];

      if (event.key === "Backspace") {
        event.preventDefault();
        userEdited();
        if (cell !== null && cell !== undefined && cell.value !== "") {
          cell.value = "";
          const joined = report();
          dispatch({ type: "edit", complete: joined.length === length });
          return;
        }
        if (index > 0) {
          const previous = cells.current[index - 1];
          if (previous !== null && previous !== undefined) {
            previous.value = "";
            previous.focus();
          }
          const joined = report();
          dispatch({ type: "edit", complete: joined.length === length });
        }
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        userEdited();
        if (cell !== null && cell !== undefined) {
          cell.value = "";
          const joined = report();
          dispatch({ type: "edit", complete: joined.length === length });
        }
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        focusCell(index - 1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        focusCell(index + 1);
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        focusCell(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        focusCell(length - 1);
        return;
      }
      if (event.key === "Enter") return;

      const normalizedKey = normalizeDigits(event.key);
      if (/^[0-9]$/.test(normalizedKey)) {
        event.preventDefault();
        userEdited();
        if (cell === null || cell === undefined) return;
        cell.value = normalizedKey;
        const joined = report();
        dispatch({ type: "edit", complete: joined.length === length });
        if (index < length - 1) focusCell(index + 1);
      }
    };

  const onCellPaste =
    (index: number) =>
    (event: ClipboardEvent<HTMLInputElement>): void => {
      if (propsRef.current.disabled || isVerificationLocked(phaseRef.current)) return;
      event.preventDefault();
      userEdited();
      const text = event.clipboardData.getData("text");
      const parsed = parseOtpText(text, length);
      if (parsed.kind === "full") {
        applyFull(parsed.digits, true);
        autoSubmit(parsed.digits);
        return;
      }
      if (parsed.kind === "partial") {
        const joined = applyPartial(parsed.digits, index);
        dispatch({ type: "edit", complete: joined.length === length });
        return;
      }
      dispatch({ type: "clipboard_invalid" });
    };

  // External value changes (for example a surface reset) write the cells; the
  // verification lock prevents a stale prop from clobbering a freshly pasted code.
  useEffect(() => {
    if (isVerificationLocked(phase)) return;
    const joined = currentDigits();
    if (joined === value) return;
    cells.current.forEach((cell, index) => {
      if (cell !== null) cell.value = value[index] ?? "";
    });
  }, [value, phase]);

  useEffect(() => {
    if (phase === "invalid_code" || phase === "rate_limited") focusCell(0);
    else if (phase === "network") pillRef.current?.focus();
    else if (phase === "clipboard_denied" || phase === "clipboard_invalid") pillRef.current?.focus();
  }, [phase]);

  const locked = isVerificationLocked(phase);
  const controlsDisabled = disabled || locked;
  const pillDisabled = controlsDisabled || phase === "reading";
  const tone =
    phase === "success"
      ? "success"
      : phase === "invalid_code"
        ? "danger"
        : phase === "clipboard_denied" ||
            phase === "clipboard_invalid" ||
            phase === "rate_limited" ||
            phase === "network"
          ? "warning"
          : "muted";

  const status: { text: string; tone: "muted" | "danger" | "warning" | "success"; assertive: boolean } =
    (() => {
      if (phase === "verifying") return { text: t("auth.code.verifying"), tone: "muted", assertive: false };
      if (phase === "success") return { text: t("auth.code.success"), tone: "success", assertive: false };
      if (phase === "invalid_code") {
        return { text: t("error.INVALID_MFA_CODE"), tone: "danger", assertive: true };
      }
      if (phase === "clipboard_denied") {
        return { text: t("auth.code.paste.denied"), tone: "warning", assertive: true };
      }
      if (phase === "clipboard_invalid") {
        return { text: t("auth.code.paste.invalid"), tone: "warning", assertive: true };
      }
      if (phase === "rate_limited") {
        return { text: t("auth.code.rateLimited"), tone: "warning", assertive: false };
      }
      if (phase === "network") {
        return { text: t("auth.code.network"), tone: "warning", assertive: false };
      }
      if (phase === "reading") return { text: t("auth.code.reading"), tone: "muted", assertive: false };
      if (notice !== null) return { text: t(notice.key), tone: notice.tone, assertive: notice.assertive };
      return { text: hint, tone: "muted", assertive: false };
    })();

  let pillIcon: ReactNode;
  if (phase === "reading" || phase === "verifying") {
    pillIcon = <span className="otp-paste__spinner" aria-hidden="true" />;
  } else if (phase === "success") {
    pillIcon = <Icon name="check" size={14} />;
  } else if (
    phase === "invalid_code" ||
    phase === "clipboard_denied" ||
    phase === "clipboard_invalid" ||
    phase === "rate_limited" ||
    phase === "network"
  ) {
    pillIcon = <Icon name="alert" size={14} />;
  } else {
    pillIcon = <Icon name="clipboard" size={14} />;
  }

  const classes = [
    "field",
    "otp-field",
    phase === "invalid_code" ? "otp-field--invalid" : null,
    phase === "success" ? "otp-field--success" : null,
    tone === "warning" ? "otp-field--warning" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} data-phase={phase}>
      <div className="otp-field__head">
        <span className="field__label otp-field__label" id={labelId}>
          {label}
        </span>
        <button
          ref={pillRef}
          type="button"
          className="otp-paste"
          aria-label={t("auth.code.paste")}
          aria-busy={phase === "reading" || phase === "verifying" ? true : undefined}
          disabled={pillDisabled}
          onClick={() => {
            void readClipboard();
          }}
        >
          <span className="otp-paste__face">
            {pillIcon}
            <span className="otp-paste__label">{t("auth.code.paste.pill")}</span>
          </span>
        </button>
      </div>

      <div
        ref={groupRef}
        className={[
          "otp",
          phase === "invalid_code" ? "otp--invalid" : null,
          phase === "success" ? "otp--success" : null,
          phase === "rate_limited" || phase === "network" ? "otp--warning" : null,
        ]
          .filter(Boolean)
          .join(" ")}
        role="group"
        aria-labelledby={labelId}
        aria-describedby={statusId}
        aria-busy={phase === "verifying" ? true : undefined}
        dir="ltr"
      >
        {Array.from({ length }, (_, index) => (
          <input
            key={index}
            className="otp__cell"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            autoCapitalize="off"
            spellCheck={false}
            maxLength={length}
            dir="ltr"
            defaultValue=""
            disabled={controlsDisabled}
            aria-label={t("auth.code.cell", {
              label,
              index: formatCount(locale, index + 1),
              total: formatCount(locale, length),
            })}
            aria-invalid={phase === "invalid_code" ? true : undefined}
            aria-describedby={statusId}
            ref={(node) => {
              cells.current[index] = node;
            }}
            onFocus={(event) => {
              event.currentTarget.select();
            }}
            onKeyDown={onCellKeyDown(index)}
            onChange={onCellChange(index)}
            onPaste={onCellPaste(index)}
          />
        ))}
      </div>

      <div className={`otp-field__status otp-field__status--${status.tone}`} id={statusId}>
        {status.assertive ? (
          <p role="alert">{status.text}</p>
        ) : (
          <p role="status" aria-live="polite" aria-atomic="true">
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}
