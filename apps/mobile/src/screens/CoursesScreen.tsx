import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { CatalogCourseSummary } from "@dr-pargal/contracts";
import { useServices, pickLocalized } from "../runtime/services";
import { useRemote } from "../data/useRemote";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Badge, Card } from "../ui/Surfaces";
import { EmptyState, ErrorState, OfflineState, Skeleton } from "../ui/States";
import { TextField } from "../ui/TextField";
import { useUi } from "../ui/UiProvider";

export function CoursesScreen({
  onOpenCourse,
}: {
  onOpenCourse: (courseId: string) => void;
}): ReactNode {
  const ui = useUi();
  const services = useServices();
  const [query, setQuery] = useState("");
  const [extra, setExtra] = useState<CatalogCourseSummary[]>([]);
  // undefined = no load-more yet (use the first page's cursor); null = the
  // last page was reached and there is nothing more to fetch.
  const [cursorState, setCursorState] = useState<string | null | undefined>(undefined);
  const [moreBusy, setMoreBusy] = useState(false);
  const [state, reload] = useRemote(
    () =>
      services.session.request((token) =>
        services.api.listCourses(token, { limit: 100 }).then((page) => {
          return page;
        }),
      ),
    [],
    {
      onExpired: services.notifySessionExpired,
      onReconnect: services.notifySessionReconnect,
    },
  );

  const firstPageCursor = state.status === "ready" ? state.data.nextCursor : null;
  const items =
    state.status === "ready" ? [...state.data.items, ...extra] : [];
  const cursor = cursorState === undefined ? firstPageCursor : cursorState;
  const term = query.trim().toLowerCase();
  const visible =
    term.length === 0
      ? items
      : items.filter((course) => pickLocalized(course.title, ui.locale).toLowerCase().includes(term));

  const loadMore = async (): Promise<void> => {
    if (moreBusy || cursor === null) return;
    setMoreBusy(true);
    try {
      const page = await services.session.request((token) =>
        services.api.listCourses(token, { limit: 100, cursor }),
      );
      const firstPage = state.status === "ready" ? state.data.items : [];
      setExtra((current) => {
        const seen = new Set([...firstPage, ...current].map((course) => course.id));
        return [...current, ...page.items.filter((course) => !seen.has(course.id))];
      });
      setCursorState(page.nextCursor);
    } catch {
      // keep current list; the retry is the same button
    } finally {
      setMoreBusy(false);
    }
  };

  return (
    <Screen scroll hasBar>
      <AppText role="h1" accessibilityRole="header">
        {ui.t("catalog.title")}
      </AppText>
      <TextField
        label={ui.t("courses.search.label")}
        placeholder={ui.t("courses.search.placeholder")}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        testID="courses-search"
      />
      {state.status === "loading" ? (
        <View style={{ gap: 12 }}>
          <Skeleton height={88} />
          <Skeleton height={88} />
          <Skeleton height={88} />
        </View>
      ) : state.status === "offline" ? (
        <OfflineState
          onRetry={() => {
            setExtra([]);
            setCursorState(undefined);
            reload();
          }}
        />
      ) : state.status === "error" ? (
        <ErrorState
          onRetry={() => {
            setExtra([]);
            setCursorState(undefined);
            reload();
          }}
        />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon="courses" title={ui.t("catalog.empty")} />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon="search" title={ui.t("courses.search.empty", { query: query.trim() })} />
        </Card>
      ) : (
        visible.map((course) => {
          const title = pickLocalized(course.title, ui.locale);
          return (
            <Pressable
              key={course.id}
              accessibilityRole="button"
              accessibilityLabel={ui.t("courses.open", { title })}
              onPress={() => onOpenCourse(course.id)}
            >
              <Card>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <AppText role="h4" style={{ flex: 1 }}>
                    {title}
                  </AppText>
                  <Badge
                    label={ui.t(course.hasAccess ? "catalog.access.available" : "catalog.access.locked")}
                    tone={course.hasAccess ? "success" : "muted"}
                  />
                </View>
                <AppText role="small" color="text-muted">
                  {course.hasAccess
                    ? course.expiresAt !== null
                      ? ui.t("home.accessUntil", { date: ui.date(course.expiresAt) })
                      : ui.t("home.lifetime")
                    : ui.t("catalog.access.locked")}
                </AppText>
              </Card>
            </Pressable>
          );
        })
      )}
      {state.status === "ready" && cursor !== null ? (
        <Button
          label={ui.t("courses.loadMore")}
          onPress={() => {
            void loadMore();
          }}
          variant="secondary"
          loading={moreBusy}
        />
      ) : null}
    </Screen>
  );
}
