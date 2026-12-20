import { useState, type ReactNode } from "react";
import {
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { textStyle } from "../design/typography";
import { AppText } from "./AppText";
import { IconButton } from "./Button";
import { useRevealFocusedField } from "./keyboard-focus";
import { useUi } from "./UiProvider";

/** Inputs share AppText's 1.3 font-scale ceiling. */
export const TEXT_INPUT_MAX_FONT_SCALE = 1.3;

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  error,
  helper,
  keyboardType,
  autoCapitalize = "none",
  autoComplete,
  maxLength,
  editable = true,
  trailing,
  onSubmitEditing,
  returnKeyType,
  testID,
  accessibilityLabel,
  ltr = false,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string | undefined;
  secureTextEntry?: boolean | undefined;
  error?: string | undefined;
  helper?: string | undefined;
  keyboardType?: TextInputProps["keyboardType"] | undefined;
  autoCapitalize?: TextInputProps["autoCapitalize"] | undefined;
  autoComplete?: TextInputProps["autoComplete"] | undefined;
  maxLength?: number | undefined;
  editable?: boolean | undefined;
  trailing?: ReactNode;
  onSubmitEditing?: (() => void) | undefined;
  returnKeyType?: TextInputProps["returnKeyType"] | undefined;
  testID?: string | undefined;
  accessibilityLabel?: string | undefined;
  /** Bidi isolation for LTR identifiers (email, password, tokens). */
  ltr?: boolean | undefined;
}): ReactNode {
  const ui = useUi();
  const revealFocusedField = useRevealFocusedField();
  const [focused, setFocused] = useState(false);
  const colors = ui.theme.colors;
  const body = textStyle(ui.theme, ui.locale, "body");
  const borderColor = error ? colors.danger : focused ? colors.focus : colors["border-control"];
  const below = error ?? helper;
  const showPlaceholder = placeholder !== undefined && placeholder.length > 0 && value.length === 0;
  return (
    <View style={{ gap: 6 }}>
      <AppText role="label" color="text-muted">
        {label}
      </AppText>
      <View
        style={{
          minHeight: 48,
          borderRadius: ui.theme.radius["radius-lg"],
          borderWidth: 2,
          borderColor,
          backgroundColor: colors["surface-raised"],
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 12,
          opacity: editable ? 1 : 0.45,
        }}
      >
        <View style={{ flex: 1, minHeight: 44, justifyContent: "center" }}>
          {showPlaceholder ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                justifyContent: "center",
              }}
            >
              <AppText
                role="body"
                color="text-muted"
                {...(testID ? { testID: `${testID}-placeholder` } : {})}
              >
                {placeholder ?? ""}
              </AppText>
            </View>
          ) : null}
          <TextInput
            testID={testID}
            accessibilityLabel={accessibilityLabel ?? label}
            value={value}
            onChangeText={onChangeText}
            secureTextEntry={secureTextEntry}
            keyboardType={keyboardType}
            autoCapitalize={autoCapitalize}
            autoComplete={autoComplete}
            autoCorrect={false}
            maxLength={maxLength}
            editable={editable}
            allowFontScaling
            maxFontSizeMultiplier={TEXT_INPUT_MAX_FONT_SCALE}
            onSubmitEditing={onSubmitEditing}
            returnKeyType={returnKeyType}
            selectionColor={colors.primary}
            onFocus={() => {
              setFocused(true);
              revealFocusedField?.();
            }}
            onBlur={() => setFocused(false)}
            style={{
              width: "100%",
              minHeight: 44,
              color: colors.text,
              fontFamily: body.fontFamily,
              fontSize: body.fontSize,
              lineHeight: body.lineHeight,
              textAlign: ltr ? "left" : ui.textAlign,
              ...(ltr ? { direction: "ltr" as const, writingDirection: "ltr" as const } : {}),
              paddingVertical: 8,
            }}
          />
        </View>
        {trailing}
      </View>
      {below ? (
        <AppText role="caption" color={error ? "danger" : "text-muted"} accessibilityRole={error ? "alert" : "text"}>
          {below}
        </AppText>
      ) : null}
    </View>
  );
}

export function PasswordField({
  label,
  value,
  onChangeText,
  error,
  helper,
  autoComplete = "password",
  onSubmitEditing,
  testID,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string | undefined;
  helper?: string | undefined;
  autoComplete?: TextInputProps["autoComplete"] | undefined;
  onSubmitEditing?: (() => void) | undefined;
  testID?: string | undefined;
}): ReactNode {
  const ui = useUi();
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={!visible}
      error={error}
      helper={helper}
      autoComplete={autoComplete}
      onSubmitEditing={onSubmitEditing}
      testID={testID}
      ltr
      trailing={
        <IconButton
          label={ui.t(visible ? "auth.password.hide" : "auth.password.show")}
          icon={visible ? "eyeOff" : "eye"}
          onPress={() => setVisible((current) => !current)}
          size={18}
        />
      }
    />
  );
}
