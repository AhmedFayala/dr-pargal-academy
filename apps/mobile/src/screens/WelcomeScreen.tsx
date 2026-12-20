import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { AppText } from "../ui/AppText";
import { BrandLockup, BrandMark } from "../ui/Brand";
import { Button } from "../ui/Button";
import { Banner } from "../ui/Surfaces";
import { TopControls } from "../ui/TopControls";
import { useInsets } from "../ui/insets";
import { useUi } from "../ui/UiProvider";
import { LegalFooter } from "./AuthLayout";

/** Header/footer reserve used for symmetric padding so the block centre is the screen centre. */
export const WELCOME_TOP_ROW_HEIGHT = 48;
export const WELCOME_HEADER_GAP = 16;

export function WelcomeScreen({
  onSignIn,
  onCreateAccount,
  notice,
}: {
  onSignIn: () => void;
  onCreateAccount: () => void;
  notice?: string | undefined;
}): ReactNode {
  const ui = useUi();
  const insets = useInsets();
  const verticalReserve = insets.top + WELCOME_HEADER_GAP + WELCOME_TOP_ROW_HEIGHT + 16;
  return (
    <View style={{ flex: 1, backgroundColor: ui.theme.colors.bg }}>
      <View
        testID="welcome-top-row"
        style={{
          position: "absolute",
          top: insets.top + WELCOME_HEADER_GAP,
          left: 16,
          right: 16,
          zIndex: 2,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "nowrap",
        }}
      >
        <BrandLockup size="sm" />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <TopControls />
        </View>
      </View>

      <ScrollView
        testID="welcome-scroll"
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 16,
          paddingTop: verticalReserve,
          paddingBottom: verticalReserve,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          testID="welcome-block"
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "stretch",
            gap: 24,
          }}
        >
          <View style={{ alignItems: "center", gap: 12 }}>
            <BrandMark size={72} />
            <AppText role="h1" align="center" accessibilityRole="header">
              {ui.t("welcome.title")}
            </AppText>
            <AppText role="body" color="text-muted" align="center">
              {ui.t("welcome.body")}
            </AppText>
          </View>
          {notice ? <Banner kind="info" text={notice} /> : null}
          <View style={{ gap: 12 }}>
            <Button label={ui.t("welcome.signIn")} onPress={onSignIn} testID="welcome-sign-in" />
            <Button
              label={ui.t("welcome.createAccount")}
              onPress={onCreateAccount}
              variant="secondary"
              testID="welcome-create-account"
            />
          </View>
        </View>
      </ScrollView>

      <View
        testID="welcome-legal"
        style={{
          position: "absolute",
          left: 16,
          right: 16,
          bottom: insets.bottom + 12,
          alignItems: "center",
        }}
      >
        <LegalFooter />
      </View>
    </View>
  );
}
