import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type {
  CatalogCourseSummary,
  EntitlementHistoryItem,
  StudentEntitlementSummary,
  StudentSubscriptionQuote,
} from "@dr-pargal/contracts";
import { useServices, pickLocalized } from "../runtime/services";
import { isolateBidi } from "../design/numerals";
import { useRemote } from "../data/useRemote";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Banner, Card, SectionHeader } from "../ui/Surfaces";
import { EmptyState, ErrorState, OfflineState, Skeleton } from "../ui/States";
import { daysRemainingKey } from "../ui/format";
import { useUi } from "../ui/UiProvider";

type QuoteState =
  | { status: "loading" }
  | { status: "ready"; quote: StudentSubscriptionQuote }
  | { status: "error" };

/**
 * The student history contract exposes no id field, so an item is keyed by its
 * full safe projection. Two pages repeating the same entry collapse to one.
 */
function historyItemKey(item: EntitlementHistoryItem): string {
  return JSON.stringify([
    item.kind,
    item.occurredAt,
    item.courseId,
    item.courseSlug,
    item.planBefore?.id ?? null,
    item.planAfter?.id ?? null,
    item.durationDays,
    item.amountPaidPiastres,
    item.deductedPiastres,
    item.remainingDays,
    item.newExpiry,
  ]);
}

export function SubscriptionScreen(): ReactNode {
  const ui = useUi();
  const services = useServices();
  const [state, rawReload] = useRemote<{
    entitlements: StudentEntitlementSummary[];
    history: EntitlementHistoryItem[];
    historyCursor: string | null;
    courses: CatalogCourseSummary[];
  }>(
    () =>
      services.session.request(async (token) => {
        const [entitlementPage, historyPage, coursePage] = await Promise.all([
          services.api.listEntitlements(token, { limit: 100 }),
          services.api.listEntitlementHistory(token, { limit: 20 }),
          services.api.listCourses(token, { limit: 100 }),
        ]);
        return {
          entitlements: entitlementPage.items,
          history: historyPage.items,
          historyCursor: historyPage.nextCursor,
          courses: coursePage.items,
        };
      }),
    [],
    {
      onExpired: services.notifySessionExpired,
      onReconnect: services.notifySessionReconnect,
    },
  );
  const [historyExtra, setHistoryExtra] = useState<EntitlementHistoryItem[]>([]);
  // undefined = no load-more yet (use the first page's cursor); null = terminal.
  const [historyCursor, setHistoryCursor] = useState<string | null | undefined>(undefined);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [quotes, setQuotes] = useState<Record<string, QuoteState>>({});

  const reload = (): void => {
    setHistoryExtra([]);
    setHistoryCursor(undefined);
    setQuotes({});
    rawReload();
  };

  const loadMoreHistory = async (): Promise<void> => {
    const cursor =
      historyCursor === undefined
        ? state.status === "ready"
          ? state.data.historyCursor
          : null
        : historyCursor;
    if (historyBusy || cursor === null) return;
    setHistoryBusy(true);
    try {
      const page = await services.session.request((token) =>
        services.api.listEntitlementHistory(token, { limit: 20, cursor }),
      );
      setHistoryExtra((current) => {
        const firstPage = state.status === "ready" ? state.data.history : [];
        const seen = new Set([...firstPage, ...current].map(historyItemKey));
        const fresh = page.items.filter((item) => {
          const key = historyItemKey(item);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return [...current, ...fresh];
      });
      setHistoryCursor(page.nextCursor);
    } catch {
      // keep current list; the same button is the retry
    } finally {
      setHistoryBusy(false);
    }
  };

  const loadQuote = async (courseId: string, planId: string): Promise<void> => {
    setQuotes((current) => ({ ...current, [courseId]: { status: "loading" } }));
    try {
      const quote = await services.session.request((token) =>
        services.api.getSubscriptionQuote(token, courseId, planId),
      );
      setQuotes((current) => ({ ...current, [courseId]: { status: "ready", quote } }));
    } catch {
      setQuotes((current) => ({ ...current, [courseId]: { status: "error" } }));
    }
  };

  const titleFor = (courses: CatalogCourseSummary[], courseId: string, fallback: string): string => {
    const match = courses.find((course) => course.id === courseId);
    return match ? pickLocalized(match.title, ui.locale) : fallback;
  };

  const historyItems = (() => {
    const seen = new Set<string>();
    const combined: EntitlementHistoryItem[] = [];
    for (const item of [
      ...(state.status === "ready" ? state.data.history : []),
      ...historyExtra,
    ]) {
      const key = historyItemKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined;
  })();

  const renderHistoryItem = (item: EntitlementHistoryItem, courses: CatalogCourseSummary[], index: number): ReactNode => {
    const kindKey =
      item.kind === "grant"
        ? "subscription.history.kind.grant"
        : item.kind === "upgrade"
          ? "subscription.history.kind.upgrade"
          : item.kind === "renewal"
            ? "subscription.history.kind.renewal"
            : item.kind === "revoke"
              ? "subscription.history.kind.revoke"
              : item.kind === "refund"
                ? "subscription.history.kind.refund"
                : item.kind === "chargeback"
                  ? "subscription.history.kind.chargeback"
                  : "subscription.history.kind.expired";
    return (
      <Card key={`${item.kind}-${item.occurredAt}-${index}`}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <AppText role="h4" style={{ flex: 1 }}>
            {ui.t(kindKey)}
          </AppText>
          <AppText role="caption" color="text-muted">
            {ui.date(item.occurredAt)}
          </AppText>
        </View>
        <AppText role="small" color="text-muted">
          {titleFor(courses, item.courseId, item.courseSlug)}
        </AppText>
        {item.planBefore !== null || item.planAfter !== null ? (
          <AppText role="caption" color="text-muted">
            {`${item.planBefore ? ui.t("subscription.history.from", { plan: pickLocalized(item.planBefore.name, ui.locale) }) : ""} ${
              item.planAfter ? ui.t("subscription.history.to", { plan: pickLocalized(item.planAfter.name, ui.locale) }) : ""
            }`.trim()}
          </AppText>
        ) : null}
        {item.amountPaidPiastres !== null ? (
          <AppText role="small">
            {ui.t("subscription.history.paid", { amount: isolateBidi(ui.piastres(item.amountPaidPiastres)) })}
          </AppText>
        ) : null}
        {item.deductedPiastres !== null && item.deductedPiastres > 0 ? (
          <AppText role="caption" color="text-muted">
            {ui.t("subscription.history.deducted", { amount: isolateBidi(ui.piastres(item.deductedPiastres)) })}
          </AppText>
        ) : null}
        {item.newExpiry !== null ? (
          <AppText role="caption" color="text-muted">
            {ui.t("subscription.history.newExpiry", { date: ui.date(item.newExpiry) })}
          </AppText>
        ) : null}
      </Card>
    );
  };

  return (
    <Screen scroll hasBar>
      <AppText role="h1" accessibilityRole="header">
        {ui.t("subscription.title")}
      </AppText>
      {state.status === "loading" ? (
        <View style={{ gap: 12 }}>
          <Skeleton height={120} />
          <Skeleton height={120} />
        </View>
      ) : state.status === "offline" ? (
        <OfflineState onRetry={reload} />
      ) : state.status === "error" ? (
        <ErrorState onRetry={reload} />
      ) : (
        <>
          {state.data.entitlements.length === 0 ? (
            <Card>
              <EmptyState
                icon="subscription"
                title={ui.t("subscription.empty.title")}
                body={ui.t("subscription.empty.body")}
              />
            </Card>
          ) : (
            state.data.entitlements.map((entitlement) => {
              const quote = quotes[entitlement.courseId];
              return (
                <Card key={entitlement.courseId}>
                  <AppText role="h4">
                    {titleFor(state.data.courses, entitlement.courseId, entitlement.courseSlug)}
                  </AppText>
                  <AppText role="small" color="text-muted">
                    {`${ui.t("subscription.plan")}: ${pickLocalized(entitlement.plan.name, ui.locale)}`}
                  </AppText>
                  <AppText role="small" color="text-muted">
                    {entitlement.expiresAt !== null
                      ? ui.t("subscription.expires", { date: ui.date(entitlement.expiresAt) })
                      : ui.t("subscription.noExpiry")}
                  </AppText>
                  {entitlement.daysRemaining !== null ? (
                    <AppText role="small" color="text-muted">
                      {ui.t(daysRemainingKey(ui.locale, entitlement.daysRemaining), {
                        days: ui.number(entitlement.daysRemaining),
                      })}
                    </AppText>
                  ) : null}
                  {quote === undefined ? (
                    <Button
                      label={ui.t("subscription.quote.action")}
                      onPress={() => {
                        void loadQuote(entitlement.courseId, entitlement.plan.id);
                      }}
                      variant="secondary"
                    />
                  ) : quote.status === "loading" ? (
                    <Skeleton height={24} />
                  ) : quote.status === "error" ? (
                    <Banner kind="info" text={ui.t("subscription.quote.error")} />
                  ) : (
                    <View style={{ gap: 4 }}>
                      <AppText role="label" color="text-muted">
                        {ui.t("subscription.quote.title")}
                      </AppText>
                      <AppText role="small">
                        {ui.t("subscription.quote.planPrice", {
                          amount: isolateBidi(ui.piastres(quote.quote.fullPricePiastres)),
                        })}
                      </AppText>
                      {quote.quote.deductedPiastres > 0 ? (
                        <AppText role="small">
                          {ui.t("subscription.quote.deducted", {
                            amount: isolateBidi(ui.piastres(quote.quote.deductedPiastres)),
                          })}
                        </AppText>
                      ) : null}
                      <AppText role="h4">
                        {ui.t("subscription.quote.due", {
                          amount: isolateBidi(ui.piastres(quote.quote.amountDuePiastres)),
                        })}
                      </AppText>
                      <AppText role="caption" color="text-muted">
                        {ui.t("subscription.quote.body")}
                      </AppText>
                    </View>
                  )}
                </Card>
              );
            })
          )}

          <Card>
            <AppText role="h4">{ui.t("subscription.contact.title")}</AppText>
            <AppText role="small" color="text-muted">
              {ui.t("subscription.contact.body")}
            </AppText>
            <AppText role="caption" color="text-muted">
              {ui.t("subscription.contact.note")}
            </AppText>
          </Card>
          <Card>
            <AppText role="caption" color="text-muted">
              {ui.t("subscription.upgrade.unavailable")}
            </AppText>
          </Card>

          <SectionHeader title={ui.t("subscription.history.title")} />
          {historyItems.length === 0 ? (
            <Card>
              <AppText role="small" color="text-muted" align="center">
                {ui.t("subscription.history.empty")}
              </AppText>
            </Card>
          ) : (
            historyItems.map((item, index) =>
              renderHistoryItem(item, state.data.courses, index),
            )
          )}
          {(() => {
            const historyCursorNow = historyCursor === undefined ? state.data.historyCursor : historyCursor;
            return historyCursorNow !== null ? (
              <Button
                label={ui.t("courses.loadMore")}
                onPress={() => {
                  void loadMoreHistory();
                }}
                variant="secondary"
                loading={historyBusy}
              />
            ) : null;
          })()}
        </>
      )}
    </Screen>
  );
}
