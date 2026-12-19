import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { DeviceListResponse } from "@dr-pargal/contracts";
import { errorMessageKey } from "../api/errors";
import { DeviceManagementError } from "../auth/device-management";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Banner, Badge, Card } from "../ui/Surfaces";
import { useUi } from "../ui/UiProvider";
import { AuthLayout } from "./AuthLayout";

/**
 * Limited device-management screen reached after the fourth-device refusal:
 * list devices, sign one out, then sign in again.
 */
export function DeviceManageScreen({
  list,
  currentDeviceId,
  onRevoke,
  onDone,
}: {
  list: DeviceListResponse;
  currentDeviceId: string;
  onRevoke: (deviceId: string) => Promise<void>;
  onDone: () => void;
}): ReactNode {
  const ui = useUi();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revoked, setRevoked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const revoke = async (deviceId: string): Promise<void> => {
    if (busyId !== null) return;
    setBusyId(deviceId);
    setError(null);
    try {
      await onRevoke(deviceId);
      setRevoked(ui.t("device.manage.revoked"));
    } catch (reason) {
      if (reason instanceof DeviceManagementError && reason.code === "EXPIRED") {
        setError(ui.t("device.manage.expired"));
      } else {
        setError(ui.t(errorMessageKey(reason)));
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AuthLayout title={ui.t("device.manage.title")} sub={ui.t("device.manage.sub")}>
      {revoked ? <Banner kind="success" text={revoked} /> : null}
      {error ? <Banner kind="danger" text={error} /> : null}
      <AppText role="small" color="text-muted">
        {ui.t("device.manage.limit", { count: ui.number(list.maxDevices) })}
      </AppText>
      {list.devices.length === 0 ? <Banner kind="info" text={ui.t("device.manage.empty")} /> : null}
      {list.devices.map((device) => {
        const isCurrent = device.deviceId === currentDeviceId;
        return (
          <Card key={device.deviceId}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <AppText role="h4">{ui.t("device.manage.platform")}</AppText>
              {isCurrent ? <Badge label={ui.t("device.manage.current")} tone="primary" /> : null}
            </View>
            <AppText role="small" color="text-muted">
              {`${ui.t("device.manage.lastSeen")}: ${ui.date(device.lastSeenAt)}`}
            </AppText>
            <AppText role="caption" color="text-muted">
              {`${ui.t("device.manage.firstSeen")}: ${ui.date(device.firstSeenAt)}`}
            </AppText>
            {!isCurrent ? (
              <Button
                label={ui.t("device.manage.revoke")}
                onPress={() => {
                  void revoke(device.deviceId);
                }}
                variant="secondary"
                loading={busyId === device.deviceId}
                disabled={busyId !== null}
              />
            ) : null}
          </Card>
        );
      })}
      <Button label={ui.t("device.manage.signIn")} onPress={onDone} testID="device-manage-done" />
    </AuthLayout>
  );
}

export function SessionExpiredScreen({ onSignIn }: { onSignIn: () => void }): ReactNode {
  const ui = useUi();
  return (
    <AuthLayout title={ui.t("session.expired.title")} sub={ui.t("session.expired.body")}>
      <Button label={ui.t("session.expired.signIn")} onPress={onSignIn} />
    </AuthLayout>
  );
}
