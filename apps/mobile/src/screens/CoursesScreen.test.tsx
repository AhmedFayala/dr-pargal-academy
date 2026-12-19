// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { t } from "@dr-pargal/i18n";
import type { CatalogCourseListResponse } from "@dr-pargal/contracts";
import type { AppServices } from "../runtime/services";
import { ServicesProvider } from "../runtime/services";
import { UiProvider } from "../ui/UiProvider";
import { CoursesScreen } from "./CoursesScreen";

afterEach(() => cleanup());

const course = (id: string, en: string, ar: string, hasAccess = true) => ({
  id,
  slug: `course-${id}`,
  title: { ar, en },
  hasAccess,
  expiresAt: null,
});

const page1: CatalogCourseListResponse = {
  items: [course("a", "Psychiatry Foundations", "أساسيات الطب النفسي")],
  nextCursor: "v1:c2",
};
const page2: CatalogCourseListResponse = {
  items: [course("b", "Neuroscience Foundations", "أساسيات علم الأعصاب", false)],
  nextCursor: null,
};

function renderCourses(listCourses: AppServices["api"]["listCourses"]) {
  const services = {
    api: { listCourses },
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
        <CoursesScreen onOpenCourse={() => undefined} />
      </ServicesProvider>
    </UiProvider>,
  );
}

describe("courses pagination", () => {
  test("the last page hides load-more and does not append duplicates", async () => {
    const listCourses = vi.fn(async (_token: string, query: { limit?: number; cursor?: string }) =>
      query.cursor === "v1:c2" ? page2 : page1,
    );
    renderCourses(listCourses);
    await waitFor(() => expect(screen.getByText("Psychiatry Foundations")).toBeTruthy());
    const loadMore = screen.getByText(t("en", "courses.loadMore"));
    fireEvent.click(loadMore);
    await waitFor(() => expect(screen.getByText("Neuroscience Foundations")).toBeTruthy());
    expect(screen.queryByText(t("en", "courses.loadMore"))).toBeNull();
    expect(screen.getAllByText("Psychiatry Foundations")).toHaveLength(1);
    expect(screen.getAllByText("Neuroscience Foundations")).toHaveLength(1);
  });
});
