import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../ui/AppText";
import { BrandLockup } from "../ui/Brand";
import { IconButton } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { TopControls } from "../ui/TopControls";
import { useUi } from "../ui/UiProvider";

import { formatYear } from "../ui/format";

export function AuthLayout({
  title,
  sub,
  children,
  back,
  footer,
}: {
  title: string;
  sub?: string | undefined;
  children: ReactNode;
  back?: (() => void) | undefined;
  footer?: ReactNode;
}): ReactNode {
  const ui = useUi();
  return (
    <Screen scroll>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <BrandLockup size="sm" />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TopControls />
        </View>
      </View>
      {back ? (
        <View style={{ flexDirection: "row", justifyContent: "flex-start" }}>
          <View style={{ transform: [{ scaleX: ui.dir === "rtl" ? -1 : 1 }] }}>
            <IconButton label={ui.t("common.back")} icon="arrow" onPress={back} />
          </View>
        </View>
      ) : null}
      <View style={{ gap: 6 }}>
        <AppText role="h1" accessibilityRole="header">
          {title}
        </AppText>
        {sub ? (
          <AppText role="body" color="text-muted">
            {sub}
          </AppText>
        ) : null}
      </View>
      {children}
      {footer ?? null}
    </Screen>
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
