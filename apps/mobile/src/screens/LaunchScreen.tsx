import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, View } from "react-native";
import { Path, Svg } from "react-native-svg";
import { BrandWordmark } from "../ui/Brand";
import { useUi } from "../ui/UiProvider";
import {
  LAUNCH_GEOMETRY,
  LAUNCH_SETTLED_AT,
  LAUNCH_TIMING,
  completeLaunchFrame,
  launchFrameAt,
} from "../design/launch-motion";

/**
 * Branded first launch. The native splash shows the completed arch at the
 * window centre, and this surface starts from that exact frame (same size,
 * same centre); only the wordmark rises and fades in. When the app is ready the
 * content fades out over the opaque launch background and the overlay unmounts
 * before Welcome appears, so no launch mark ever overlaps Welcome. Geometry is
 * identical in light and dark; only token colours change. Readiness is never
 * delayed: a slow boot holds the settled full brand name with no spinner.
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
  const contentOpacity = useRef(new Animated.Value(1)).current;
  const opacityRef = useRef(contentOpacity);
  opacityRef.current = contentOpacity;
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

  const frame = ready || reducedMotion
    ? completeLaunchFrame()
    : active
      ? launchFrameAt(elapsed, false)
      : launchFrameAt(0, false);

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
      }}
    >
      <Animated.View style={{ flex: 1, opacity: contentOpacity }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <View
            style={{
              width: LAUNCH_GEOMETRY.archSize,
              height: LAUNCH_GEOMETRY.archSize,
              transform: [{ translateY: LAUNCH_GEOMETRY.archVisualOffset }],
            }}
          >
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
              />
              <Path
                d="M12 27v-9a4 4 0 0 1 8 0v9"
                stroke={ui.theme.colors.accent}
                strokeWidth={1.6}
                strokeLinecap="round"
                opacity={0.55}
              />
            </Svg>
          </View>
        </View>
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: "50%",
            alignItems: "center",
            transform: [
              {
                translateY:
                  LAUNCH_GEOMETRY.archSize / 2 +
                  LAUNCH_GEOMETRY.archVisualOffset +
                  LAUNCH_GEOMETRY.nameGap,
              },
            ],
          }}
        >
          <View
            style={{
              width: "100%",
              alignItems: "center",
              opacity: frame.nameOpacity,
              transform: [{ translateY: frame.nameOffset }],
            }}
          >
            <BrandWordmark align="center" />
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
