import type { AdminPlanListResponse, AdminPlanSummary } from "@dr-pargal/contracts";
import type { SelectOption } from "../components/ui/Field";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";
import { formatMoney } from "./format";
import { useApiQuery } from "./query";
import { sectionsApi } from "./sections";

export type PlanOptions = {
  options: SelectOption[];
  plans: AdminPlanSummary[];
  loading: boolean;
  /** True when the selected course has no active plan. */
  empty: boolean;
};

/**
 * Active plans of one course for the subscription dialogs. The catalog is small
 * (bounded by the API at 100) so one cached read serves every dialog; the course
 * filter is applied here because the plans list is course-agnostic.
 */
export function usePlanOptions(courseId: string): PlanOptions {
  const { api } = useSession();
  const { locale } = useLocale();
  const query = useApiQuery<AdminPlanListResponse>("plan-options", (signal) =>
    sectionsApi.plans(api, { limit: 100, status: "active" }, signal),
  );

  const all = query.data === null ? [] : query.data.items;
  const plans = courseId === "" ? [] : all.filter((plan) => plan.courseId === courseId);
  return {
    options: plans.map((plan) => ({
      value: plan.id,
      label: `${locale === "ar" ? plan.nameAr : plan.nameEn} · ${formatMoney(locale, plan.pricePiastres)}`,
    })),
    plans,
    loading: query.loading,
    empty: !query.loading && query.error === null && courseId !== "" && plans.length === 0,
  };
}
