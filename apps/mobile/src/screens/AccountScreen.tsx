import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import type { Locale } from "@dr-pargal/i18n";
import type { ThemeChoice } from "../design/theme-choice";
import type { UserProfile } from "@dr-pargal/contracts";
import { useServices } from "../runtime/services";
import { errorMessageKey } from "../api/errors";
import { useRemote } from "../data/useRemote";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Badge, Banner, Card, SectionHeader } from "../ui/Surfaces";
import { EmptyState, ErrorState, LoadingState, OfflineState } from "../ui/States";
import { TextField } from "../ui/TextField";
import { useUi } from "../ui/UiProvider";

export function AccountScreen({
  user,
  appVersion,
  onSignOut,
  onChangeLocale,
  onChangeTheme,
  onOpenSite,
}: {
  user: UserProfile;
  appVersion: string;
  onSignOut: () => Promise<void>;
  onChangeLocale: (locale: Locale) => Promise<void>;
  onChangeTheme: (mode: ThemeChoice) => void;
  onOpenSite: () => void;
}): ReactNode {
  const ui = useUi();
  const services = useServices();
  const [name, setName] = useState(user.name ?? "");
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [revokeBusy, setRevokeBusy] = useState<string | null>(null);

  useEffect(() => {
    setName(user.name ?? "");
  }, [user.name]);

  const [devices, reloadDevices] = useRemote(() => services.session.request((token) => services.api.listDevices(token)), [], {
    onExpired: services.notifySessionExpired,
    onReconnect: services.notifySessionReconnect,
  });
  const [consents, reloadConsents] = useRemote(
    () => services.session.request((token) => services.api.listConsentRecords(token)),
    [],
    { onExpired: services.notifySessionExpired, onReconnect: services.notifySessionReconnect },
  );

  const saveProfile = async (): Promise<void> => {
    if (saving) return;
    const trimmed = name.trim();
    if (trimmed.length > 80) {
      setSaveError(ui.t("profile.name.invalid"));
      return;
    }
    setSaving(true);
    setSaveNotice(null);
    setSaveError(null);
    try {
      const updated = await services.session.request((token) =>
        services.api.updateMe(token, {
          name: trimmed.length > 0 ? trimmed : null,
          locale: ui.locale,
        }),
      );
      await services.session.updateStoredUser(updated.user);
      setSaveNotice(ui.t("profile.updated"));
    } catch (error) {
      setSaveError(ui.t(errorMessageKey(error)));
    } finally {
      setSaving(false);
    }
  };

  const revokeDevice = async (deviceId: string): Promise<void> => {
    if (revokeBusy !== null) return;
    setRevokeBusy(deviceId);
    try {
      await services.session.request((token) => services.api.revokeDevice(token, deviceId));
      reloadDevices();
    } catch {
      // the list stays as-is; the retry is the same row button
    } finally {
      setRevokeBusy(null);
    }
  };

  const signOut = async (): Promise<void> => {
    if (signOutBusy) return;
    setSignOutBusy(true);
    try {
      await onSignOut();
    } finally {
      setSignOutBusy(false);
    }
  };

  const consentKindKey = (kind: string) => {
    switch (kind) {
      case "terms":
        return "consent.kind.terms" as const;
      case "privacy":
        return "consent.kind.privacy" as const;
      case "rights":
        return "consent.kind.rights" as const;
      default:
        return "consent.kind.refund" as const;
    }
  };

  return (
    <Screen scroll hasBar>
      <AppText role="h1" accessibilityRole="header">
        {ui.t("account.title")}
      </AppText>

      <SectionHeader title={ui.t("account.profile")} />
      <Card>
        {saveNotice ? <Banner kind="success" text={saveNotice} /> : null}
        {saveError ? <Banner kind="danger" text={saveError} /> : null}
        <TextField
          label={ui.t("profile.name.label")}
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
          testID="account-name"
        />
        <AppText role="small" color="text-muted">
          {`${ui.t("account.email")}: ${user.email}`}
        </AppText>
        <Button
          label={ui.t("account.save")}
          onPress={() => {
            void saveProfile();
          }}
          loading={saving}
          testID="account-save"
        />
      </Card>

      <SectionHeader title={ui.t("account.preferences")} />
      <Card>
        <AppText role="label" color="text-muted">
          {ui.t("account.language")}
        </AppText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              label={ui.t("account.language.ar")}
              onPress={() => {
                void onChangeLocale("ar");
              }}
              variant={ui.locale === "ar" ? "primary" : "secondary"}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={ui.t("account.language.en")}
              onPress={() => {
                void onChangeLocale("en");
              }}
              variant={ui.locale === "en" ? "primary" : "secondary"}
            />
          </View>
        </View>
        <AppText role="label" color="text-muted">
          {ui.t("account.theme")}
        </AppText>
        <View style={{ flexDirection: "column", gap: 8 }}>
          <Button
            label={ui.t("account.theme.system")}
            onPress={() => onChangeTheme("system")}
            variant={ui.themeChoice === "system" ? "primary" : "secondary"}
          />
          <Button
            label={ui.t("account.theme.light")}
            onPress={() => onChangeTheme("light")}
            variant={ui.themeChoice === "light" ? "primary" : "secondary"}
          />
          <Button
            label={ui.t("account.theme.dark")}
            onPress={() => onChangeTheme("dark")}
            variant={ui.themeChoice === "dark" ? "primary" : "secondary"}
          />
        </View>
        <AppText role="small" color="text-muted">
          {`${ui.t("account.preferences.speed")}: ${ui.t("account.preferences.speed.unavailable")}`}
        </AppText>
        <AppText role="small" color="text-muted">
          {`${ui.t("account.preferences.notifications")}: ${ui.t("account.preferences.notifications.unavailable")}`}
        </AppText>
      </Card>

      <SectionHeader title={ui.t("account.devices")} />
      <Card>
        {devices.status === "loading" ? (
          <LoadingState />
        ) : devices.status === "offline" ? (
          <OfflineState onRetry={reloadDevices} />
        ) : devices.status === "error" ? (
          <ErrorState onRetry={reloadDevices} />
        ) : devices.data.devices.length === 0 ? (
          <EmptyState icon="account" title={ui.t("account.devices.empty")} />
        ) : (
          devices.data.devices.map((device) => {
            const current = device.deviceId === services.device.deviceId;
            return (
              <View key={device.deviceId} style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <AppText role="small" style={{ fontWeight: "600" }}>
                    {ui.t("device.manage.platform")}
                  </AppText>
                  {current ? <Badge label={ui.t("device.manage.current")} tone="primary" /> : null}
                </View>
                <AppText role="caption" color="text-muted">
                  {`${ui.t("device.manage.lastSeen")}: ${ui.date(device.lastSeenAt)}`}
                </AppText>
                {!current ? (
                  <Button
                    label={ui.t("device.manage.revoke")}
                    onPress={() => {
                      void revokeDevice(device.deviceId);
                    }}
                    variant="secondary"
                    loading={revokeBusy === device.deviceId}
                    disabled={revokeBusy !== null}
                  />
                ) : null}
              </View>
            );
          })
        )}
      </Card>

      <SectionHeader title={ui.t("consent.title")} />
      <Card>
        {consents.status === "loading" ? (
          <LoadingState />
        ) : consents.status === "offline" ? (
          <OfflineState onRetry={reloadConsents} />
        ) : consents.status === "error" ? (
          <ErrorState onRetry={reloadConsents} />
        ) : consents.data.items.length === 0 ? (
          <AppText role="small" color="text-muted">
            {ui.t("consent.empty")}
          </AppText>
        ) : (
          consents.data.items.map((record, index) => (
            <View key={`${record.policyKind}-${record.textVersion}-${index}`} style={{ gap: 2 }}>
              <AppText role="small" style={{ fontWeight: "600" }}>
                {ui.t(consentKindKey(record.policyKind))}
              </AppText>
              <AppText role="caption" color="text-muted">
                {`${record.textVersion} · ${ui.date(record.acceptedAt)}`}
              </AppText>
            </View>
          ))
        )}
      </Card>

      <SectionHeader title={ui.t("account.legal")} />
      <Card>
        <AppText role="small" color="text-muted">
          {ui.t("account.legal.unavailable")}
        </AppText>
        <Button label={ui.t("account.legal.site")} onPress={onOpenSite} variant="secondary" />
        <AppText role="small" color="text-muted">
          {`${ui.t("account.support")}: ${ui.t("account.support.unavailable")}`}
        </AppText>
        <AppText role="small" color="text-muted">
          {`${ui.t("account.deletion")}: ${ui.t("account.deletion.unavailable")}`}
        </AppText>
      </Card>

      <Card>
        <AppText role="small" color="text-muted">
          {ui.t("app.version", { version: appVersion })}
        </AppText>
        <AppText role="caption" color="text-muted" testID="account-developer-credit">
          {ui.t("credit.developer")}
        </AppText>
      </Card>

      <Button
        label={ui.t("shell.signOut")}
        onPress={() => {
          void signOut();
        }}
        variant="secondary"
        loading={signOutBusy}
        testID="account-sign-out"
      />
    </Screen>
  );
}
