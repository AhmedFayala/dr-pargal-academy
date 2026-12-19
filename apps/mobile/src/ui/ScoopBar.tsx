import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Path, Svg } from "react-native-svg";
import type { MessageKey } from "@dr-pargal/i18n";
import type { Direction } from "../design/direction";
import { SCOOP_BAR } from "../design/scoop-spec";
import { barLayout, buildScoopPath, destinationBoxes } from "../design/scoop-path";
import {
  anchorOf,
  scoopFrame,
  scoopTravel,
  type ScoopFrame,
} from "../design/scoop-motion";
import type { MobileTheme } from "../design/theme";
import type { Tab } from "../navigation/navigation";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";
import { useUi } from "./UiProvider";

export const TAB_ITEMS: ReadonlyArray<{ tab: Tab; icon: IconName; labelKey: MessageKey }> = [
  { tab: "home", icon: "home", labelKey: "app.tab.home" },
  { tab: "courses", icon: "courses", labelKey: "app.tab.courses" },
  { tab: "subscription", icon: "subscription", labelKey: "app.tab.subscription" },
  { tab: "account", icon: "account", labelKey: "app.tab.account" },
];

/**
 * Props-driven bar view: one continuous SVG path (scoop width segment + 12,
 * smooth falloff) plus the rendered lens element (segment - 8 wide, 60 high,
 * 22dp radius), active destination 5dp lower with the 14x3 bronze arch
 * indicator. Always opaque in this build; geometry is identical in light,
 * dark, Arabic and English.
 */
export function ScoopBarView({
  width,
  insetBottom,
  direction,
  theme,
  labels,
  tablistLabel,
  activeIndex,
  fromIndex,
  toIndex,
  frame,
  onSelect,
}: {
  width: number;
  insetBottom: number;
  direction: Direction;
  theme: MobileTheme;
  labels: Record<Tab, string>;
  tablistLabel: string;
  activeIndex: number;
  fromIndex: number;
  toIndex: number;
  frame: ScoopFrame;
  onSelect: (tab: Tab) => void;
}): ReactNode {
  const layout = barLayout(width, insetBottom);
  const d = buildScoopPath({
    width: layout.barWidth,
    scoopCenterX: frame.centerX,
    scoopWidth: frame.scoopWidth,
    depth: SCOOP_BAR.scoopDepth + frame.settleY,
  });
  const boxes = destinationBoxes(layout, direction, activeIndex);
  const colors = theme.colors;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={tablistLabel}
      style={{
        position: "absolute",
        left: layout.left,
        right: layout.left,
        bottom: layout.bottomOffset,
        height: layout.height,
        zIndex: 10,
      }}
    >
      <Svg width={layout.barWidth} height={layout.height} viewBox={`0 0 ${layout.barWidth} ${layout.height}`}>
        <Path d={d} fill={colors["surface-raised"]} stroke={colors.border} strokeWidth={1} />
      </Svg>
      <View
        testID="scoop-lens"
        pointerEvents="none"
        style={{
          position: "absolute",
          left: frame.centerX - frame.lensWidth / 2,
          top: (layout.height - SCOOP_BAR.lensHeight) / 2 + SCOOP_BAR.activeOffset,
          width: frame.lensWidth,
          height: SCOOP_BAR.lensHeight,
          borderRadius: SCOOP_BAR.lensRadius,
          backgroundColor: colors["primary-soft"],
          transform: [{ translateY: frame.settleY }],
        }}
      />
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          direction,
          flexDirection: "row",
        }}
      >
        {TAB_ITEMS.map((item, index) => {
          const active = index === activeIndex;
          const box = boxes[index];
          const travelOffset =
            fromIndex === toIndex
              ? active
                ? SCOOP_BAR.activeOffset
                : 0
              : index === fromIndex
                ? SCOOP_BAR.activeOffset * (1 - frame.progress)
                : index === toIndex
                  ? SCOOP_BAR.activeOffset * frame.progress
                  : 0;
          return (
            <Pressable
              key={item.tab}
              accessibilityRole="tab"
              accessibilityLabel={labels[item.tab]}
              accessibilityState={{ selected: active }}
              aria-selected={active}
              onPress={() => onSelect(item.tab)}
              style={{
                width: box?.hitWidth ?? layout.segmentWidth,
                height: SCOOP_BAR.height,
                alignItems: "center",
                justifyContent: "center",
                paddingTop: 10,
                gap: 2,
                transform: [{ translateY: travelOffset }],
              }}
            >
              <Icon
                name={item.icon}
                size={SCOOP_BAR.iconSize}
                color={active ? colors.primary : colors["text-muted"]}
                strokeWidth={SCOOP_BAR.iconStroke}
              />
              <AppText
                role="barLabel"
                align="center"
                numberOfLines={1}
                style={{ color: active ? colors.primary : colors["text-muted"] }}
              >
                {labels[item.tab]}
              </AppText>
              <View
                style={{
                  width: SCOOP_BAR.indicatorWidth,
                  height: SCOOP_BAR.indicatorHeight,
                  borderTopLeftRadius: 3,
                  borderTopRightRadius: 3,
                  borderRadius: 2,
                  backgroundColor: active ? colors.accent : "transparent",
                }}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type Travel = {
  fromIndex: number;
  toIndex: number;
  t: number;
  fromAnchor: ReturnType<typeof anchorOf> | null;
};

export function ScoopBar({
  width,
  insetBottom,
  activeTab,
  onSelect,
  reducedMotion,
}: {
  width: number;
  insetBottom: number;
  activeTab: Tab;
  onSelect: (tab: Tab) => void;
  reducedMotion: boolean;
}): ReactNode {
  const ui = useUi();
  const activeIndex = Math.max(
    0,
    TAB_ITEMS.findIndex((item) => item.tab === activeTab),
  );
  const [travel, setTravel] = useState<Travel>({
    fromIndex: activeIndex,
    toIndex: activeIndex,
    t: 1,
    fromAnchor: null,
  });
  const raf = useRef<number | null>(null);
  const currentAnchorRef = useRef<ReturnType<typeof anchorOf> | null>(null);

  const layout = barLayout(width, insetBottom);
  const frame = scoopFrame({
    layout,
    direction: ui.dir,
    fromIndex: travel.fromIndex,
    toIndex: travel.toIndex,
    t: travel.t,
    reducedMotion,
    ...(travel.fromAnchor !== null ? { fromAnchor: travel.fromAnchor } : {}),
  });
  currentAnchorRef.current = anchorOf(frame);

  useEffect(() => {
    // Resize / direction change snaps to the current destination.
    setTravel({ fromIndex: activeIndex, toIndex: activeIndex, t: 1, fromAnchor: null });
    // activeIndex intentionally excluded: that change is handled by the travel effect.
  }, [width, ui.dir, insetBottom]);

  useEffect(() => {
    if (activeIndex === travel.toIndex) return;
    if (reducedMotion) {
      setTravel({ fromIndex: activeIndex, toIndex: activeIndex, t: 1, fromAnchor: null });
      return;
    }
    // Retarget from the current visual position (interruption), not from the
    // previous destination, so a mid-travel tap never jumps backwards.
    const origin = currentAnchorRef.current;
    const previousTarget = travel.toIndex;
    setTravel({
      fromIndex: previousTarget,
      toIndex: activeIndex,
      t: 0,
      fromAnchor: origin,
    });
    const started = Date.now();
    const tick = (): void => {
      const next = Math.min(1, (Date.now() - started) / scoopTravel.durationMs);
      setTravel((current) =>
        current.toIndex === activeIndex ? { ...current, t: next } : current,
      );
      if (next < 1) {
        raf.current = requestAnimationFrame(tick);
      }
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
    // activeIndex/reducedMotion drive the travel; travel.toIndex is read as the
    // previous target at the moment the active tab changes.
  }, [activeIndex, reducedMotion]);

  const labels: Record<Tab, string> = {
    home: ui.t("app.tab.home"),
    courses: ui.t("app.tab.courses"),
    subscription: ui.t("app.tab.subscription"),
    account: ui.t("app.tab.account"),
  };
  return (
    <ScoopBarView
      width={width}
      insetBottom={insetBottom}
      direction={ui.dir}
      theme={ui.theme}
      labels={labels}
      tablistLabel={ui.t("app.tabs.label")}
      activeIndex={activeIndex}
      fromIndex={travel.fromIndex}
      toIndex={travel.toIndex}
      frame={frame}
      onSelect={onSelect}
    />
  );
}
