import type { ReactNode } from "react";
import { View } from "react-native";
import { ApiError } from "../api/client";
import { useServices, pickLocalized } from "../runtime/services";
import { useRemote } from "../data/useRemote";
import { AppText } from "../ui/AppText";
import { Button, IconButton } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Screen } from "../ui/Screen";
import { Badge, Banner, Card, SectionHeader } from "../ui/Surfaces";
import { ErrorState, LoadingState, OfflineState } from "../ui/States";
import { formatDuration } from "../ui/format";
import { useUi } from "../ui/UiProvider";

export function CourseDetailScreen({
  courseId,
  onBack,
}: {
  courseId: string;
  onBack: () => void;
}): ReactNode {
  const ui = useUi();
  const services = useServices();
  const [state, reload] = useRemote(
    () => services.session.request((token) => services.api.getCourse(token, courseId)),
    [courseId],
    {
      onExpired: services.notifySessionExpired,
      onReconnect: services.notifySessionReconnect,
    },
  );

  const backRow = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View style={{ transform: [{ scaleX: ui.dir === "rtl" ? -1 : 1 }] }}>
        <IconButton label={ui.t("common.back")} icon="arrow" onPress={onBack} />
      </View>
      <AppText role="h3" accessibilityRole="header" style={{ flex: 1 }}>
        {ui.t("catalog.title")}
      </AppText>
    </View>
  );

  if (state.status === "loading") {
    return (
      <Screen>
        {backRow}
        <LoadingState />
      </Screen>
    );
  }
  if (state.status === "offline") {
    return (
      <Screen>
        {backRow}
        <OfflineState onRetry={reload} />
      </Screen>
    );
  }
  if (state.status === "error") {
    const notFound = state.error instanceof ApiError && state.error.code === "NOT_FOUND";
    return (
      <Screen scroll>
        {backRow}
        {notFound ? (
          <Card>
            <AppText role="h4" align="center">
              {ui.t("courses.detail.unavailable.title")}
            </AppText>
            <AppText role="small" color="text-muted" align="center">
              {ui.t("courses.detail.unavailable.body")}
            </AppText>
            <Button label={ui.t("common.back")} onPress={onBack} variant="secondary" />
          </Card>
        ) : (
          <ErrorState onRetry={reload} />
        )}
      </Screen>
    );
  }

  const course = state.data;
  const title = pickLocalized(course.title, ui.locale);
  return (
    <Screen scroll>
      {backRow}
      <View style={{ gap: 8 }}>
        <AppText role="h2" accessibilityRole="header">
          {title}
        </AppText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Badge
            label={ui.t(course.hasAccess ? "catalog.access.available" : "catalog.access.locked")}
            tone={course.hasAccess ? "success" : "muted"}
          />
          <AppText role="small" color="text-muted">
            {course.hasAccess
              ? course.expiresAt !== null
                ? ui.t("home.accessUntil", { date: ui.date(course.expiresAt) })
                : ui.t("home.lifetime")
              : ui.t("catalog.access.locked")}
          </AppText>
        </View>
      </View>
      <Banner kind="info" text={ui.t("courses.detail.notice")} />
      <SectionHeader title={ui.t("courses.detail.lessons")} />
      {course.lessons.length === 0 ? (
        <Card>
          <AppText role="small" color="text-muted" align="center">
            {ui.t("catalog.lessons.empty")}
          </AppText>
        </Card>
      ) : (
        course.lessons.map((lesson) => {
          const duration = formatDuration(ui.locale, lesson.durationSeconds);
          const available = lesson.state === "available";
          return (
            <Card key={lesson.id}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: ui.theme.radius["radius-full"],
                    backgroundColor: ui.theme.colors["primary-soft"],
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AppText role="data" color="primary" align="center">
                    {ui.number(lesson.position)}
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText role="small" style={{ fontWeight: "600" }}>
                    {pickLocalized(lesson.title, ui.locale)}
                  </AppText>
                  <AppText role="caption" color="text-muted">
                    {duration ?? ui.t("catalog.duration.unknown")}
                  </AppText>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon
                    name={available ? "check" : "lock"}
                    size={16}
                    color={available ? ui.theme.colors.success : ui.theme.colors["text-muted"]}
                  />
                  <AppText
                    role="caption"
                    color={available ? "success" : "text-muted"}
                  >
                    {ui.t(available ? "catalog.access.available" : "catalog.access.locked")}
                  </AppText>
                </View>
              </View>
              <AppText role="caption" color="text-muted">
                {ui.t("courses.detail.lesson", { position: ui.number(lesson.position) })}
              </AppText>
            </Card>
          );
        })
      )}
    </Screen>
  );
}
