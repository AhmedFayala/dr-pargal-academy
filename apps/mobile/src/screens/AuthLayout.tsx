import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import { AppText, LogicalStartAlignProvider } from "../ui/AppText";
import { Button } from "../ui/Button";
import { RevealFocusedFieldContext } from "../ui/keyboard-focus";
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
export const AUTH_KEYBOARD_ANIM_MS = 180;
export const AUTH_FOCUS_SCROLL_MARGIN = 16;

/** True only when the content actually overflows the measured viewport. */
export function authScrollable(contentHeight: number, viewportHeight: number): boolean {
  return viewportHeight > 0 && contentHeight > viewportHeight + AUTH_SCROLL_EPSILON;
}

export type AuthFrameInput = {
  insets: { top: number; bottom: number };
  topRowHeight: number;
  footerHeight: number;
  hasFooter: boolean;
  keyboardHeight: number;
};

export type AuthFrame = {
  topReserve: number;
  keyboardOpen: boolean;
  footerVisible: boolean;
  footerArea: number;
  marginBottom: number;
  paddingTop: number;
  paddingBottom: number;
};

/**
 * Pure auth-family frame. With the keyboard closed the effective top padding is
 * max(topReserve, footerArea) and the bottom padding is max(0, topReserve −
 * footerArea), so paddingTop − paddingBottom = footerArea and the block centre
 * is the screen centre for every measured footer height (no clamp shift when
 * a wrapped footer is taller than the top reserve). With the keyboard open the
 * footer is hidden, the scroll view is lifted by the measured IME height and
 * there is no bottom reserve: the block is centred in the region between the
 * header band and the IME, and a form that fits there is not scrollable.
 */
export function authFrame({
  insets,
  topRowHeight,
  footerHeight,
  hasFooter,
  keyboardHeight,
}: AuthFrameInput): AuthFrame {
  const topReserve = insets.top + AUTH_TOP_ROW_GAP + topRowHeight + AUTH_TOP_ROW_GAP;
  const keyboardOpen = keyboardHeight > 0;
  const footerVisible = hasFooter && !keyboardOpen;
  const footerArea = footerVisible ? footerHeight + insets.bottom + AUTH_FOOTER_BOTTOM_GAP : 0;
  if (keyboardOpen) {
    return {
      topReserve,
      keyboardOpen: true,
      footerVisible: false,
      footerArea: 0,
      marginBottom: keyboardHeight,
      paddingTop: topReserve,
      paddingBottom: 0,
    };
  }
  return {
    topReserve,
    keyboardOpen: false,
    footerVisible,
    footerArea,
    marginBottom: footerArea,
    paddingTop: Math.max(topReserve, footerArea),
    paddingBottom: Math.max(0, topReserve - footerArea),
  };
}

/**
 * Lift height for the ScrollView above the IME. React Native's Android
 * keyboard event reports the IME inset minus the system-bar bottom inset
 * (ReactRootView.java checkForKeyboardEvents); this edge-to-edge app draws
 * behind the navigation bar, so the bar inset must be added back.
 */
export function authKeyboardLift(
  platform: string,
  reportedHeight: number,
  bottomInset: number,
): number {
  const base = Math.max(0, reportedHeight);
  return platform === "android" ? base + Math.max(0, bottomInset) : base;
}

/** Inner height available to the auth block for a screen and frame. */
export function authInnerHeight(screenHeight: number, frame: AuthFrame): number {
  return screenHeight - frame.marginBottom - frame.paddingTop - frame.paddingBottom;
}

/** Block centre for a screen and frame (used to prove the settled geometry). */
export function authBlockCentre(screenHeight: number, frame: AuthFrame): number {
  return frame.paddingTop + authInnerHeight(screenHeight, frame) / 2;
}

function scheduleAfterLayout(callback: () => void): () => void {
  const raf = (globalThis as { requestAnimationFrame?: (cb: () => void) => number })
    .requestAnimationFrame;
  if (typeof raf === "function") {
    const id = raf(() => {
      callback();
    });
    return () => {
      const cancel = (globalThis as { cancelAnimationFrame?: (id: number) => void })
        .cancelAnimationFrame;
      cancel?.(id);
    };
  }
  const id = setTimeout(callback, 0);
  return () => clearTimeout(id);
}

function useKeyboardState(): { open: boolean; height: number } {
  const [state, setState] = useState<{ open: boolean; height: number }>({
    open: false,
    height: 0,
  });
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      setState({ open: true, height: Math.max(0, event.endCoordinates.height) });
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setState({ open: false, height: 0 }));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return state;
}

/**
 * One family shell for the pre-entry auth surfaces (sign-in, create account,
 * reset password and their siblings): the shared brand top row with the back
 * control integrated as its leading 48dp control (never a lone-arrow row), a
 * vertically centred block with rhythmic heading/form spacing, and a quiet
 * switch link pinned above the safe-area inset at the bottom. The scroll view
 * shows an indicator and accepts scrolling only when the content is taller
 * than the measured viewport, so a screen that fits has no scrollbar. The top
 * row height and footer height are measured, not assumed; the keyboard lift
 * animates the measured IME height and reveals the focused input above it.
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
  const keyboard = useKeyboardState();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [topRowHeight, setTopRowHeight] = useState(AUTH_TOP_ROW_HEIGHT);
  const [footerHeight, setFooterHeight] = useState(0);

  const closedFrame = authFrame({
    insets,
    topRowHeight,
    footerHeight,
    hasFooter: Boolean(footer),
    keyboardHeight: 0,
  });
  const openFrame = authFrame({
    insets,
    topRowHeight,
    footerHeight,
    hasFooter: Boolean(footer),
    keyboardHeight: keyboard.open
      ? authKeyboardLift(Platform.OS, keyboard.height, insets.bottom)
      : 0,
  });
  const frame = keyboard.open ? openFrame : closedFrame;
  const scrollable = authScrollable(contentHeight, viewportHeight);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: keyboard.open ? 1 : 0,
      duration: AUTH_KEYBOARD_ANIM_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [keyboard.open, progress]);

  const obstruction = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [closedFrame.marginBottom, openFrame.marginBottom],
  });
  const padTop = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [closedFrame.paddingTop, openFrame.paddingTop],
  });
  const padBottom = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [closedFrame.paddingBottom, openFrame.paddingBottom],
  });

  const revealFocusedField = useCallback((): void => {
    if (!keyboard.open) return;
    const scroll = scrollRef.current as unknown as {
      scrollResponderScrollNativeHandleToKeyboard?: (
        handle: unknown,
        offset: number,
        preventNegative: boolean,
      ) => void;
    } | null;
    const focused = (
      TextInput as unknown as {
        State?: { currentlyFocusedInput?: () => unknown };
      }
    ).State?.currentlyFocusedInput?.();
    const reveal = scroll?.scrollResponderScrollNativeHandleToKeyboard;
    if (!scroll || !focused || typeof reveal !== "function") return;
    try {
      reveal.call(scroll, focused, AUTH_FOCUS_SCROLL_MARGIN, true);
    } catch {
      // The focused field stays where it is if a platform lacks the handle API.
    }
  }, [keyboard.open]);

  useEffect(() => {
    if (!keyboard.open) return undefined;
    return scheduleAfterLayout(revealFocusedField);
  }, [keyboard.open, revealFocusedField]);

  return (
    <LogicalStartAlignProvider>
      <View style={{ flex: 1, backgroundColor: ui.theme.colors.bg, direction: ui.dir }}>
        <View
          testID="auth-header"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: frame.topReserve,
            paddingTop: insets.top + AUTH_TOP_ROW_GAP,
            paddingHorizontal: 16,
            backgroundColor: ui.theme.colors.bg,
            zIndex: 2,
          }}
        >
          <View onLayout={(event) => setTopRowHeight(event.nativeEvent.layout.height)}>
            <BrandTopRow back={back} />
          </View>
        </View>

        <RevealFocusedFieldContext.Provider value={revealFocusedField}>
          <Animated.View style={{ flex: 1, marginBottom: obstruction }}>
            <ScrollView
              ref={scrollRef}
              testID="auth-scroll"
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={scrollable}
              scrollEnabled={scrollable}
              onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
              onContentSizeChange={(_width, height) => setContentHeight(height)}
            >
              <Animated.View style={{ height: padTop }} />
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
              <Animated.View style={{ height: padBottom }} />
            </ScrollView>
          </Animated.View>
        </RevealFocusedFieldContext.Provider>

        {frame.footerVisible ? (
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
