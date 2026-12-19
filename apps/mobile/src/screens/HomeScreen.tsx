import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { CatalogCourseSummary, StudentEntitlementSummary, UserProfile } from "@dr-pargal/contracts";
import { useServices, pickLocalized } from "../runtime/services";
import { useRemote } from "../data/useRemote";
import { daysRemainingKey, greetingName } from "../ui/format";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Card, SectionHeader } from "../ui/Surfaces";
import { ErrorState, EmptyState, OfflineState, Skeleton } from "../ui/States";
import { useUi } from "../ui/UiProvider";

export function HomeScreen({
  user,
  onOpenCourse,
  onViewCourses,
}: {
  user: UserProfile;
  onOpenCourse: (courseId: string) => void;
  onViewCourses: () => void;
}): ReactNode {
  const ui = useUi();
  const services = useServices();
  const [state, reload] = useRemote<{
    courses: CatalogCourseSummary[];
    entitlements: StudentEntitlementSummary[];
  }>(
    () =>
      services.session.request(async (token) => {
        const [coursePage, entitlementPage] = await Promise.all([
          services.api.listCourses(token, { limit: 100 }),
          services.api.listEntitlements(token, { limit: 100 }),
        ]);
        return { courses: coursePage.items, entitlements: entitlementPage.items };
      }),
    [],
    {
      onExpired: services.notifySessionExpired,
      onReconnect: services.notifySessionReconnect,
    },
  );

  const name = greetingName(user.name);
  const owned = state.status === "ready" ? state.data.courses.filter((course) => course.hasAccess) : [];
  const entitlementById = new Map(
    state.status === "ready" ? state.data.entitlements.map((item) => [item.courseId, item]) : [],
  );

  return (
    <Screen scroll hasBar>
      <AppText role="h1" accessibilityRole="header">
        {name !== null ? ui.t("home.greeting", { name }) : ui.t("home.greeting.guest")}
      </AppText>

      <SectionHeader
        title={ui.t("home.myCourses")}
        action={
          <View>
            <Button
              label={ui.t("home.viewAll")}
              onPress={onViewCourses}
              variant="ghost"
              testID="home-view-all"
            />
          </View>
        }
      />
      {state.status === "loading" ? (
        <View style={{ gap: 12 }}>
          <Skeleton height={96} />
          <Skeleton height={96} />
        </View>
      ) : state.status === "offline" ? (
        <OfflineState onRetry={reload} />
      ) : state.status === "error" ? (
        <ErrorState onRetry={reload} />
      ) : owned.length === 0 ? (
        <Card>
          <EmptyState
            icon="courses"
            title={ui.t("home.myCourses.empty")}
            body={ui.t("home.myCourses.emptyHint")}
          />
        </Card>
      ) : (
        owned.map((course) => {
          const entitlement = entitlementById.get(course.id);
          const title = pickLocalized(course.title, ui.locale);
          return (
            <Pressable
              key={course.id}
              accessibilityRole="button"
              accessibilityLabel={ui.t("courses.open", { title })}
              onPress={() => onOpenCourse(course.id)}
            >
              <Card>
                <AppText role="h4">{title}</AppText>
                {entitlement ? (
                  <AppText role="small" color="text-muted">
                    {pickLocalized(entitlement.plan.name, ui.locale)}
                  </AppText>
                ) : null}
                <AppText role="small" color="text-muted">
                  {course.expiresAt !== null
                    ? ui.t("home.accessUntil", { date: ui.date(course.expiresAt) })
                    : ui.t("home.lifetime")}
                </AppText>
                {entitlement && entitlement.daysRemaining !== null ? (
                  <AppText role="small" color="text-muted">
                    {ui.t(daysRemainingKey(ui.locale, entitlement.daysRemaining), {
                      days: ui.number(entitlement.daysRemaining),
                    })}
                  </AppText>
                ) : null}
              </Card>
            </Pressable>
          );
        })
      )}

      <SectionHeader title={ui.t("home.continue.title")} />
      <Card>
        <AppText role="small" color="text-muted">
          {ui.t("home.continue.empty")}
        </AppText>
      </Card>

      <SectionHeader title={ui.t("home.newLectures.title")} />
      <Card>
        <AppText role="small" color="text-muted">
          {ui.t("home.newLectures.empty")}
        </AppText>
      </Card>
    </Screen>
  );
}
