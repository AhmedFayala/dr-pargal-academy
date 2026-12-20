import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, View } from "react-native";
import { Path, Svg } from "react-native-svg";
import { AppText } from "../ui/AppText";
import { useUi } from "../ui/UiProvider";
import {
  ARCH_INNER_LENGTH,
  ARCH_OUTER_LENGTH,
  LAUNCH_GEOMETRY,
  LAUNCH_SETTLED_AT,
  LAUNCH_TIMING,
  completeLaunchFrame,
  launchFrameAt,
} from "../design/launch-motion";

/**
 * Branded first launch: the arch draws itself, the brand name rises and fades
 * in, then the overlay cross-fades to the ready screen. Geometry is identical in
 * light and dark; only token colours change. It never holds readiness: a ready
 * boot completes the current frame and fades out immediately, and a slow boot
 * settles into a calm static mark with no spinner or loop.
 */
export function LaunchScreen({
  active,
  ready,
  reducedMotion,
  onHidden,
}: {
  active: boolean;
  ready: boolean;
  reducedMotion: boolean;
  onHidden: () => void;
}): ReactNode {
  const ui = useUi();
  const [elapsed, setElapsed] = useState(0);
  const opacity = useRef(new Animated.Value(1)).current;
  const opacityRef = useRef(opacity);
  opacityRef.current = opacity;
  const hiddenRef = useRef(false);

  useEffect(() => {
    if (!active || ready || reducedMotion) return;
    const start = Date.now();
    let frame: ReturnType<typeof setTimeout> | number | null = null;
    let cancelled = false;
    const tick = (): void => {
      if (cancelled) return;
      const next = Date.now() - start;
      setElapsed(next);
      if (next < LAUNCH_SETTLED_AT) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (frame !== null) {
        if (typeof frame === "number") cancelAnimationFrame(frame);
        else clearTimeout(frame);
      }
    };
  }, [active, ready, reducedMotion]);

  useEffect(() => {
    if (!ready) return;
    const animation = Animated.timing(opacityRef.current, {
      toValue: 0,
      duration: reducedMotion ? LAUNCH_TIMING.reducedFade : LAUNCH_TIMING.fade,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !hiddenRef.current) {
        hiddenRef.current = true;
        onHidden();
      }
    });
    return () => {
      animation.stop();
    };
  }, [ready, reducedMotion, onHidden]);

  useEffect(() => {
    return () => {
      hiddenRef.current = true;
    };
  }, []);

  const frame = ready || reducedMotion || !active ? completeLaunchFrame() : launchFrameAt(elapsed, false);
  const outerOffset = ARCH_OUTER_LENGTH * (1 - frame.outer);
  const innerOffset = ARCH_INNER_LENGTH * (1 - frame.inner);

  return (
    <Animated.View
      testID="launch-screen"
      accessibilityLabel={ui.t("brand.short")}
      accessible
      pointerEvents={ready ? "none" : "auto"}
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 20,
        backgroundColor: ui.theme.colors.bg,
        alignItems: "center",
        justifyContent: "center",
        opacity,
      }}
    >
      <View style={{ alignItems: "center", gap: LAUNCH_GEOMETRY.nameGap }}>
        <Svg
          width={LAUNCH_GEOMETRY.archSize}
          height={LAUNCH_GEOMETRY.archSize}
          viewBox="0 0 32 32"
          fill="none"
        >
          <Path
            d="M6 27V14a10 10 0 0 1 20 0v13"
            stroke={ui.theme.colors.accent}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeDasharray={`${ARCH_OUTER_LENGTH} ${ARCH_OUTER_LENGTH}`}
            strokeDashoffset={outerOffset}
          />
          <Path
            d="M12 27v-9a4 4 0 0 1 8 0v9"
            stroke={ui.theme.colors.accent}
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0.55}
            strokeDasharray={`${ARCH_INNER_LENGTH} ${ARCH_INNER_LENGTH}`}
            strokeDashoffset={innerOffset}
          />
        </Svg>
        <AppText
          role="h3"
          align="center"
          accessibilityRole="header"
          style={{
            opacity: frame.nameOpacity,
            transform: [{ translateY: frame.nameOffset }],
          }}
        >
          {ui.t("brand.short")}
        </AppText>
      </View>
    </Animated.View>
  );
}
