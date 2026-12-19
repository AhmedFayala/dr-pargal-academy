import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../ui/AppText";
import { BrandLockup, BrandMark } from "../ui/Brand";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Banner } from "../ui/Surfaces";
import { TopControls } from "../ui/TopControls";
import { useUi } from "../ui/UiProvider";
import { LegalFooter } from "./AuthLayout";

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
      <View style={{ alignItems: "center", gap: 12, paddingVertical: 32 }}>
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
      <LegalFooter />
    </Screen>
  );
}
