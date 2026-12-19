import { useRef, useState, type ReactNode } from "react";
import { Pressable, TextInput, View, type TextInputInstance } from "react-native";
import {
  classifyOtpInput,
  isAssertivePhase,
  isVerificationLocked,
  otpReducer,
  parseOtpText,
  type OtpAction,
  type OtpPhase,
  type ParsedOtpText,
} from "../auth/otp";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { useUi } from "./UiProvider";

export type OtpOutcome = "success" | "invalid" | "rate_limited" | "network" | "rejected";

/**
 * Six confirmation-code cells with a compact paste pill. Auto-submit happens
 * only after a complete clipboard paste (strict grammar); manual typing uses
 * the primary Verify button. One request per code is enforced by a ref lock.
 */
export function OtpCode({
  code,
  onChange,
  onComplete,
  readClipboard,
  submitLabel,
  label,
  disabled = false,
}: {
  code: string;
  onChange: (digits: string) => void;
  onComplete: (digits: string) => Promise<OtpOutcome>;
  readClipboard: () => Promise<string>;
  submitLabel: string;
  label: string;
  disabled?: boolean;
}): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  const [phase, setPhase] = useState<OtpPhase>("idle");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const inFlight = useRef(false);

  const dispatch = (action: OtpAction): void => {
    setPhase((current) => otpReducer(current, action));
  };

  const locked = isVerificationLocked(phase) || disabled;

  const verify = async (digits: string): Promise<void> => {
    if (inFlight.current || digits.length !== 6) return;
    inFlight.current = true;
    dispatch({ type: "verify_start" });
    try {
      const outcome = await onComplete(digits);
      if (outcome === "success") {
        dispatch({ type: "verify_success" });
      } else if (outcome === "invalid") {
        dispatch({ type: "verify_invalid" });
        onChange("");
        inputRef.current?.focus();
      } else if (outcome === "rate_limited") {
        dispatch({ type: "verify_rate_limited" });
        onChange("");
      } else if (outcome === "network") {
        dispatch({ type: "verify_network" });
      } else {
        dispatch({ type: "verify_rejected", complete: digits.length === 6 });
      }
    } finally {
      inFlight.current = false;
    }
  };

  const applyParsed = async (parsed: ParsedOtpText): Promise<void> => {
    if (parsed.kind === "full") {
      onChange(parsed.digits);
      dispatch({ type: "fill", complete: true });
      await verify(parsed.digits);
    } else if (parsed.kind === "partial") {
      onChange(parsed.digits);
      dispatch({ type: "fill", complete: false });
      inputRef.current?.focus();
    } else {
      dispatch({ type: "clipboard_invalid" });
    }
  };

  const handleTyping = (text: string): void => {
    if (locked) return;
    const action = classifyOtpInput(code, text, 6);
    if (action.kind === "manual") {
      onChange(action.digits);
      dispatch({ type: "edit", complete: action.digits.length === 6 });
      return;
    }
    // Native paste/autofill takes the same strict grammar and auto-submit path
    // as the paste pill.
    void applyParsed(action.parsed);
  };

  const handlePaste = async (): Promise<void> => {
    if (locked || inFlight.current) return;
    dispatch({ type: "read_start" });
    let text: string;
    try {
      text = await readClipboard();
    } catch {
      dispatch({ type: "clipboard_denied" });
      return;
    }
    await applyParsed(parseOtpText(text, 6));
  };

  const statusText =
    phase === "reading"
      ? ui.t("auth.code.reading")
      : phase === "verifying"
        ? ui.t("auth.code.verifying")
        : phase === "success"
          ? ui.t("auth.code.success")
          : phase === "invalid_code"
            ? ui.t("error.INVALID_VERIFICATION_CODE")
            : phase === "clipboard_denied"
              ? ui.t("auth.code.paste.denied")
              : phase === "clipboard_invalid"
                ? ui.t("auth.code.paste.invalid")
                : phase === "rate_limited"
                  ? ui.t("auth.code.rateLimited")
                  : phase === "network"
                    ? ui.t("auth.code.network")
                    : "";
  const statusColor =
    phase === "success"
      ? "success"
      : phase === "invalid_code" || phase === "clipboard_denied" || phase === "clipboard_invalid"
        ? "danger"
        : phase === "rate_limited" || phase === "network"
          ? "warning"
          : "text-muted";
  const cellBorder =
    phase === "invalid_code"
      ? colors.danger
      : phase === "success"
        ? colors.success
        : focused
          ? colors.focus
          : colors["border-control"];
  const digits = code.padEnd(6, " ").slice(0, 6).split("");

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AppText role="label" color="text-muted" style={{ flex: 1 }}>
          {label}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ui.t("auth.code.paste")}
          onPress={handlePaste}
          disabled={locked}
          style={({ pressed }) => ({
            minHeight: 48,
            paddingHorizontal: 12,
            borderRadius: ui.theme.radius["radius-full"],
            borderWidth: 1,
            borderColor: colors["border-control"],
            backgroundColor: pressed ? colors.tint : colors["surface-raised"],
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            opacity: locked ? 0.45 : 1,
          })}
        >
          <Icon name="clipboard" size={16} color={colors.text} />
          <AppText role="caption" color="text">
            {ui.t("auth.code.paste.pill")}
          </AppText>
        </Pressable>
      </View>

      <Pressable
        onPress={() => inputRef.current?.focus()}
        accessible={false}
        style={{
          direction: "ltr",
          flexDirection: "row",
          justifyContent: "center",
          gap: 4,
          maxWidth: 328,
          width: "100%",
          alignSelf: "center",
        }}
      >
        {digits.map((digit, index) => (
          <View
            key={index}
            style={{
              flex: 1,
              minWidth: 0,
              maxWidth: 48,
              height: 48,
              borderRadius: ui.theme.radius["radius-md"],
              borderWidth: 2,
              borderColor: cellBorder,
              backgroundColor: colors["surface-raised"],
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AppText
              role="h4"
              align="center"
              color={digit.trim() === "" ? "text-muted" : "text"}
              testID={`otp-cell-${index}`}
            >
              {digit.trim()}
            </AppText>
          </View>
        ))}
        <TextInput
          ref={inputRef}
          testID="otp-input"
          accessibilityLabel={label}
          value={code}
          onChangeText={handleTyping}
          editable={!locked}
          keyboardType="number-pad"
          maxLength={6}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          autoFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          caretHidden
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            opacity: 0.02,
            color: "transparent",
            fontSize: 1,
          }}
        />
      </Pressable>

      <View style={{ minHeight: 40 }}>
        {statusText ? (
          <AppText
            role="small"
            color={statusColor}
            align="center"
            accessibilityRole={isAssertivePhase(phase) ? "alert" : "text"}
            testID="otp-status"
          >
            {statusText}
          </AppText>
        ) : null}
      </View>

      <Button
        label={submitLabel}
        onPress={() => {
          void verify(code);
        }}
        loading={phase === "verifying"}
        disabled={disabled || code.length !== 6 || isVerificationLocked(phase)}
        testID="otp-submit"
      />
    </View>
  );
}
