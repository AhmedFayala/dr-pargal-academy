import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Path, Svg } from "react-native-svg";
import type { MessageKey } from "@dr-pargal/i18n";
import type { Direction } from "../design/direction";
import { SCOOP_BAR } from "../design/scoop-spec";
import { barLayout, buildScoopPath, destinationBoxes } from "../design/scoop-path";
import { scoopFrame, scoopTravel, type ScoopFrame } from "../design/scoop-motion";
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
 * Props-driven bar view: one continuous SVG path, four quarter destinations,
 * active destination 5dp lower with the 14x3 bronze arch indicator. Always
 * opaque in this build; geometry is identical in light, dark, Arabic and English.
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
    lensWidth: frame.lensWidth,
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
  const [fromIndex, setFromIndex] = useState(activeIndex);
  const [toIndex, setToIndex] = useState(activeIndex);
  const [t, setT] = useState(1);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (activeIndex === toIndex) return;
    if (reducedMotion) {
      setFromIndex(activeIndex);
      setToIndex(activeIndex);
      setT(1);
      return;
    }
    setFromIndex(toIndex);
    setToIndex(activeIndex);
    setT(0);
    const started = Date.now();
    const tick = (): void => {
      const next = Math.min(1, (Date.now() - started) / scoopTravel.durationMs);
      setT(next);
      if (next < 1) {
        raf.current = requestAnimationFrame(tick);
      }
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, [activeIndex, reducedMotion]);

  const layout = barLayout(width, insetBottom);
  const frame = scoopFrame({
    layout,
    direction: ui.dir,
    fromIndex,
    toIndex,
    t,
    reducedMotion,
  });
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
      fromIndex={fromIndex}
      toIndex={toIndex}
      frame={frame}
      onSelect={onSelect}
    />
  );
}
