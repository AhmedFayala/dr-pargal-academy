import type { ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { AppText } from "./AppText";
import { IconButton } from "./Button";
import { useUi } from "./UiProvider";

/**
 * Sheet / modal surface. Opaque-first: `surface-raised` + 28dp radius with the
 * solid overlay scrim; the same geometry is used if a future glass gate opens.
 */
export function Sheet({
  visible,
  title,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose?: (() => void) | undefined;
  children: ReactNode;
  testID?: string;
}): ReactNode {
  const ui = useUi();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, direction: ui.dir, backgroundColor: ui.theme.colors.overlay, justifyContent: "flex-end", padding: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ui.t("common.close")}
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={{
            direction: ui.dir,
            backgroundColor: ui.theme.colors["surface-raised"],
            borderRadius: ui.theme.radius["radius-xxl"],
            borderWidth: 1,
            borderColor: ui.theme.colors.border,
            padding: ui.theme.space["space-6"],
            gap: 12,
            maxHeight: "85%",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <AppText role="h3" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </AppText>
            {onClose ? <IconButton label={ui.t("common.close")} icon="close" onPress={onClose} /> : null}
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}
