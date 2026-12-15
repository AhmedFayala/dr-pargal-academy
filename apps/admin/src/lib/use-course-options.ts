import type { AdminCourseListResponse } from "@dr-pargal/contracts";
import type { SelectOption } from "../components/ui/Field";
import { useSession } from "../providers/SessionProvider";
import { useApiQuery } from "./query";
import { sectionsApi } from "./sections";

export type CourseOptions = {
  options: SelectOption[];
  loading: boolean;
  /** True when the API answered with no course at all. */
  empty: boolean;
};

/**
 * The course picker's options, for the three dialogs that name a course (grant an
 * entitlement, record a payment, add a plan). The list is read at the API's maximum
 * page size because a select cannot paginate; a catalog larger than a hundred
 * courses would need its own search, which is a gap this increment reports rather
 * than hides.
 */
export function useCourseOptions(): CourseOptions {
  const { api } = useSession();
  const query = useApiQuery<AdminCourseListResponse>("course-options", (signal) =>
    sectionsApi.courses(api, { limit: 100 }, signal),
  );

  const items = query.data === null ? [] : query.data.items;
  return {
    options: items.map((course) => ({ value: course.id, label: course.title })),
    loading: query.loading,
    empty: !query.loading && query.error === null && items.length === 0,
  };
}
