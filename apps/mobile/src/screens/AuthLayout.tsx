import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import { AppText, LogicalStartAlignProvider } from "../ui/AppText";
import { Button } from "../ui/Button";
import { BrandTopRow } from "../ui/TopControls";
import { useInsets } from "../ui/insets";
import { useUi } from "../ui/UiProvider";

import { formatYear } from "../ui/format";

/** Shared auth-family geometry (independent of theme and direction). */
export const AUTH_TOP_ROW_HEIGHT = 48;
export const AUTH_TOP_ROW_GAP = 16;
export const AUTH_HEADING_GAP = 6;
export const AUTH_SECTION_GAP = 24;
export const AUTH_FORM_GAP = 12;
export const AUTH_FOOTER_BOTTOM_GAP = 12;
export const AUTH_SCROLL_EPSILON = 1;

/** True only when the content actually overflows the measured viewport. */
export function authScrollable(contentHeight: number, viewportHeight: number): boolean {
  return viewportHeight > 0 && contentHeight > viewportHeight + AUTH_SCROLL_EPSILON;
}

/**
 * Bottom scroll padding that keeps the centred block's centre on the screen
 * centre while the ScrollView's viewport ends above the pinned footer.
 */
export function authBottomReserve(topReserve: number, footerArea: number): number {
  return Math.max(0, topReserve - footerArea);
}

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      setHeight(Math.max(0, event.endCoordinates.height));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/**
 * One family shell for the pre-entry auth surfaces (sign-in, create account,
 * reset password and their siblings): the shared brand top row with the back
 * control integrated as its leading 48dp control (never a lone-arrow row), a
 * vertically centred block with rhythmic heading/form spacing, and a quiet
 * switch link pinned above the safe-area inset at the bottom. The scroll view
 * shows an indicator and accepts scrolling only when the content is taller
 * than the measured viewport, so a screen that fits has no scrollbar.
 */
export function AuthLayout({
  title,
  sub,
  children,
  back,
  footer,
  footerTestID,
}: {
  title: string;
  sub?: string | undefined;
  children: ReactNode;
  back?: (() => void) | undefined;
  footer?: ReactNode;
  footerTestID?: string | undefined;
}): ReactNode {
  const ui = useUi();
  const insets = useInsets();
  const keyboardHeight = useKeyboardHeight();
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);

  const topReserve = insets.top + AUTH_TOP_ROW_GAP + AUTH_TOP_ROW_HEIGHT + AUTH_TOP_ROW_GAP;
  const keyboardOpen = keyboardHeight > 0;
  const footerVisible = Boolean(footer) && !keyboardOpen;
  const footerArea = footerVisible ? footerHeight + insets.bottom + AUTH_FOOTER_BOTTOM_GAP : 0;
  // Edge-to-edge Android does not resize the window for the IME, so the
  // ScrollView is lifted above the measured keyboard height (and the pinned
  // footer hides) instead of letting the keyboard cover the primary action.
  const bottomObstruction = keyboardOpen ? keyboardHeight : footerArea;
  const bottomReserve = keyboardOpen ? topReserve : authBottomReserve(topReserve, footerArea);
  const scrollable = authScrollable(contentHeight, viewportHeight);

  return (
    <LogicalStartAlignProvider>
      <View style={{ flex: 1, backgroundColor: ui.theme.colors.bg }}>
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: topReserve,
            paddingTop: insets.top + AUTH_TOP_ROW_GAP,
            paddingHorizontal: 16,
            backgroundColor: ui.theme.colors.bg,
            zIndex: 2,
          }}
        >
          <BrandTopRow back={back} />
        </View>

        <ScrollView
          testID="auth-scroll"
          style={{ flex: 1, marginBottom: bottomObstruction }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 16,
            paddingTop: topReserve,
            paddingBottom: bottomReserve,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={scrollable}
          scrollEnabled={scrollable}
          onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
          onContentSizeChange={(_width, height) => setContentHeight(height)}
        >
          <View
            testID="auth-block"
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "stretch",
              gap: AUTH_SECTION_GAP,
            }}
          >
            <View testID="auth-heading" style={{ gap: AUTH_HEADING_GAP }}>
              <AppText role="h2" accessibilityRole="header">
                {title}
              </AppText>
              {sub ? (
                <AppText role="body" color="text-muted">
                  {sub}
                </AppText>
              ) : null}
            </View>
            <View testID="auth-form" style={{ gap: AUTH_FORM_GAP }}>
              {children}
            </View>
          </View>
        </ScrollView>

        {footerVisible ? (
          <View
            testID={footerTestID ?? "auth-footer"}
            onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
            style={{
              position: "absolute",
              left: 16,
              right: 16,
              bottom: insets.bottom + AUTH_FOOTER_BOTTOM_GAP,
              alignItems: "center",
            }}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </LogicalStartAlignProvider>
  );
}

/** Quiet bottom switch row shared by the auth family. */
export function AuthSwitch({
  prompt,
  actionLabel,
  onPress,
  actionTestID,
}: {
  prompt: string;
  actionLabel: string;
  onPress: () => void;
  actionTestID?: string | undefined;
}): ReactNode {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        flexWrap: "wrap",
      }}
    >
      <AppText role="small" color="text-muted">
        {prompt}
      </AppText>
      <Button
        label={actionLabel}
        onPress={onPress}
        variant="ghost"
        testID={actionTestID ?? "auth-switch-action"}
      />
    </View>
  );
}

export function LegalFooter(): ReactNode {
  const ui = useUi();
  return (
    <AppText role="caption" color="text-muted" align="center">
      {ui.t("auth.legal", {
        year: formatYear(ui.locale, new Date().getFullYear()),
        brand: ui.t("app.name"),
      })}
    </AppText>
  );
}
