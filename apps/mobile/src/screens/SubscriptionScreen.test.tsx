// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { t } from "@dr-pargal/i18n";
import type {
  CatalogCourseListResponse,
  EntitlementHistoryItem,
  EntitlementHistoryResponse,
  EntitlementListResponse,
} from "@dr-pargal/contracts";
import type { AppServices } from "../runtime/services";
import { ServicesProvider } from "../runtime/services";
import { UiProvider } from "../ui/UiProvider";
import { SubscriptionScreen } from "./SubscriptionScreen";

afterEach(() => cleanup());

const historyItem = (occurredAt: string): EntitlementHistoryItem => ({
  kind: "grant",
  occurredAt,
  courseId: "22222222-2222-4222-8222-222222222222",
  courseSlug: "psychiatry-foundations",
  planBefore: null,
  planAfter: {
    id: "33333333-3333-4333-8333-333333333331",
    slug: "monthly",
    name: { ar: "شهري", en: "Monthly" },
  },
  durationDays: 30,
  amountPaidPiastres: 49900,
  deductedPiastres: null,
  remainingDays: 30,
  newExpiry: "2027-01-19T09:00:00.000Z",
});

const historyPage1: EntitlementHistoryResponse = {
  items: [historyItem("2026-12-19T10:00:00.000Z")],
  nextCursor: "h1:2:1",
};
const historyPage2: EntitlementHistoryResponse = {
  items: [historyItem("2026-11-19T10:00:00.000Z")],
  nextCursor: null,
};
const noCourses: CatalogCourseListResponse = { items: [], nextCursor: null };
const noEntitlements: EntitlementListResponse = { items: [], nextCursor: null };

function renderSubscription(
  history: (query: { cursor?: string }) => Promise<EntitlementHistoryResponse>,
) {
  const services = {
    api: {
      listEntitlements: async (): Promise<EntitlementListResponse> => noEntitlements,
      listEntitlementHistory: async (_token: string, query: { cursor?: string }) =>
        history(query),
      listCourses: async (): Promise<CatalogCourseListResponse> => noCourses,
      getSubscriptionQuote: async () => {
        throw new Error("not used");
      },
    },
    session: { request: async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn("token") },
    notifySessionExpired: vi.fn(),
    notifySessionReconnect: vi.fn(),
    device: { deviceId: "d", source: "android_id", stableAcrossReinstall: true },
    appVersion: "1.0.0",
    versionCode: 1,
    kv: { get: async () => null, set: async () => undefined, remove: async () => undefined },
    locale: () => "en" as const,
  } as unknown as AppServices;
  return render(
    <UiProvider locale="en" mode="light">
      <ServicesProvider value={services}>
        <SubscriptionScreen />
      </ServicesProvider>
    </UiProvider>,
  );
}

describe("subscription history pagination", () => {
  test("the last history page hides load-more and does not append duplicates", async () => {
    const history = vi.fn(async (query: { cursor?: string }) =>
      query.cursor === "h1:2:1" ? historyPage2 : historyPage1,
    );
    renderSubscription(history);
    await waitFor(() => expect(screen.getByText(t("en", "subscription.history.title"))).toBeTruthy());
    await waitFor(() => expect(screen.getByText(t("en", "courses.loadMore"))).toBeTruthy());
    fireEvent.click(screen.getByText(t("en", "courses.loadMore")));
    await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(t("en", "courses.loadMore"))).toBeNull());
    expect(screen.getAllByText(t("en", "subscription.history.kind.grant"))).toHaveLength(2);
  });

  test("an item repeated across history pages renders once", async () => {
    const first = historyItem("2026-12-19T10:00:00.000Z");
    const second = historyItem("2026-11-19T10:00:00.000Z");
    const history = vi.fn(async (query: { cursor?: string }) =>
      query.cursor === "h1:2:1"
        ? { items: [first, second], nextCursor: null }
        : { items: [first], nextCursor: "h1:2:1" },
    );
    renderSubscription(history);
    await waitFor(() => expect(screen.getByText(t("en", "courses.loadMore"))).toBeTruthy());
    fireEvent.click(screen.getByText(t("en", "courses.loadMore")));
    await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(t("en", "courses.loadMore"))).toBeNull());
    expect(screen.getAllByText(t("en", "subscription.history.kind.grant"))).toHaveLength(2);
  });
});
