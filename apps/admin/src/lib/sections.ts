import type {
  AdminAuditListResponse,
  AdminCourseDetail,
  AdminCourseListResponse,
  AdminCourseMutationResponse,
  AdminCreateCourseRequest,
  AdminCreateLessonRequest,
  AdminCreatePlanRequest,
  AdminEntitlementGrantRequest,
  AdminEntitlementGrantResponse,
  AdminEntitlementRevokeRequest,
  AdminLessonMutationResponse,
  AdminLessonStatusRequest,
  AdminOwnerSessionRevokeRequest,
  AdminOwnerSessionRevokeResponse,
  AdminOverviewResponse,
  AdminPaymentDetail,
  AdminPaymentListResponse,
  AdminPaymentMutationResponse,
  AdminPlanListResponse,
  AdminPlanMutationResponse,
  AdminRecordPaymentRequest,
  AdminRecordPaymentResponse,
  AdminRefundRequest,
  AdminReportsResponse,
  AdminSettingsResponse,
  AdminStudentDetailResponse,
  AdminStudentListResponse,
  AdminStudentStatusRequest,
  AdminStudentStatusResponse,
  AdminSubscriptionQuote,
  AdminUpdatePlanRequest,
  EntitlementEvent,
} from "@dr-pargal/contracts";
import type { AdminCourseStatusRequestSchema } from "@dr-pargal/contracts";
import type { AdminApi, DownloadResult } from "./api";

/**
 * The twenty-four non-auth dashboard operations of spec 0006 §4, in one place and
 * typed by `@dr-pargal/contracts`: no shape is declared here that the contract
 * already owns. Every call goes through `AdminApi`, so CSRF, one `Idempotency-Key`
 * per logical request, the single refresh replay and the step-up replay are the
 * client's business and not a section's.
 */
type QueryInput = object;

/**
 * The contracts index re-exports `AdminCourseStatusRequestSchema` but not a matching
 * `AdminCourseStatusRequest` type, so the request shape is read off the schema
 * exactly as `z.infer` would read it — no shape is re-declared in this app.
 */
export type CourseStatusRequest = (typeof AdminCourseStatusRequestSchema)["_output"];

/** Serializes a validated query object; `undefined` fields are simply absent. */
function qs(query: QueryInput): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text === "" ? "" : `?${text}`;
}

export const sectionsApi = {
  // ------------------------------------------------------------------ 1. overview
  overview(api: AdminApi, signal: AbortSignal): Promise<AdminOverviewResponse> {
    return api.get<AdminOverviewResponse>("/admin/overview", signal);
  },

  // ------------------------------------------------------------------ 2. students
  students(
    api: AdminApi,
    query: QueryInput,
    signal: AbortSignal,
  ): Promise<AdminStudentListResponse> {
    return api.get<AdminStudentListResponse>(`/admin/students${qs(query)}`, signal);
  },

  student(
    api: AdminApi,
    id: string,
    signal: AbortSignal,
  ): Promise<AdminStudentDetailResponse> {
    return api.get<AdminStudentDetailResponse>(`/admin/students/${id}`, signal);
  },

  /** `entitlement.grant` — the append-only ledger answers with the event it wrote. */
  grantEntitlement(
    api: AdminApi,
    id: string,
    body: AdminEntitlementGrantRequest,
  ): Promise<AdminEntitlementGrantResponse> {
    return api.mutate<AdminEntitlementGrantResponse>(
      `/admin/students/${id}/entitlements`,
      "POST",
      body,
    );
  },

  /** Read-only subscription quote: the same rule the payment mutation applies. */
  subscriptionQuote(
    api: AdminApi,
    id: string,
    planId: string,
    signal: AbortSignal,
  ): Promise<AdminSubscriptionQuote> {
    return api.get<AdminSubscriptionQuote>(
      `/admin/students/${id}/subscription-quote${qs({ planId })}`,
      signal,
    );
  },

  /** `entitlement.revoke`. */
  revokeEntitlement(
    api: AdminApi,
    id: string,
    body: AdminEntitlementRevokeRequest,
  ): Promise<EntitlementEvent> {
    return api.mutate<EntitlementEvent>(
      `/admin/students/${id}/entitlements/revoke`,
      "POST",
      body,
    );
  },

  /** `student.disable` / `student.enable`, chosen by the target status. */
  setStudentStatus(
    api: AdminApi,
    id: string,
    body: AdminStudentStatusRequest,
  ): Promise<AdminStudentStatusResponse> {
    return api.mutate<AdminStudentStatusResponse>(`/admin/students/${id}/status`, "POST", body);
  },

  // ------------------------------------------------------------------ 3. payments
  payments(
    api: AdminApi,
    query: QueryInput,
    signal: AbortSignal,
  ): Promise<AdminPaymentListResponse> {
    return api.get<AdminPaymentListResponse>(`/admin/payments${qs(query)}`, signal);
  },

  payment(api: AdminApi, id: string, signal: AbortSignal): Promise<AdminPaymentDetail> {
    return api.get<AdminPaymentDetail>(`/admin/payments/${id}`, signal);
  },

  /** `payment.verify` — a manually verified transfer. */
  recordPayment(
    api: AdminApi,
    body: AdminRecordPaymentRequest,
  ): Promise<AdminRecordPaymentResponse> {
    return api.mutate<AdminRecordPaymentResponse>("/admin/payments", "POST", body);
  },

  /** `payment.refund` — full only; the API refuses a partial amount. */
  refundPayment(
    api: AdminApi,
    id: string,
    body: AdminRefundRequest,
  ): Promise<AdminPaymentMutationResponse> {
    return api.mutate<AdminPaymentMutationResponse>(`/admin/payments/${id}/refund`, "POST", body);
  },

  // ------------------------------------------------------- 4. courses & lectures
  courses(
    api: AdminApi,
    query: QueryInput,
    signal: AbortSignal,
  ): Promise<AdminCourseListResponse> {
    return api.get<AdminCourseListResponse>(`/admin/courses${qs(query)}`, signal);
  },

  /** `course.create`. */
  createCourse(
    api: AdminApi,
    body: AdminCreateCourseRequest,
  ): Promise<AdminCourseMutationResponse> {
    return api.mutate<AdminCourseMutationResponse>("/admin/courses", "POST", body);
  },

  /** `course.publish` — the same operation publishes and archives. */
  setCourseStatus(
    api: AdminApi,
    id: string,
    body: CourseStatusRequest,
  ): Promise<AdminCourseMutationResponse> {
    return api.mutate<AdminCourseMutationResponse>(`/admin/courses/${id}/status`, "POST", body);
  },

  course(api: AdminApi, id: string, signal: AbortSignal): Promise<AdminCourseDetail> {
    return api.get<AdminCourseDetail>(`/admin/courses/${id}`, signal);
  },

  /** `lesson.create`. */
  createLesson(
    api: AdminApi,
    courseId: string,
    body: AdminCreateLessonRequest,
  ): Promise<AdminLessonMutationResponse> {
    return api.mutate<AdminLessonMutationResponse>(
      `/admin/courses/${courseId}/lessons`,
      "POST",
      body,
    );
  },

  /** `lesson.publish`. */
  setLessonStatus(
    api: AdminApi,
    id: string,
    body: AdminLessonStatusRequest,
  ): Promise<AdminLessonMutationResponse> {
    return api.mutate<AdminLessonMutationResponse>(`/admin/lessons/${id}/status`, "POST", body);
  },

  // ----------------------------------------------------- 5. subscriptions & plans
  plans(api: AdminApi, query: QueryInput, signal: AbortSignal): Promise<AdminPlanListResponse> {
    return api.get<AdminPlanListResponse>(`/admin/plans${qs(query)}`, signal);
  },

  /** `plan.create`. */
  createPlan(api: AdminApi, body: AdminCreatePlanRequest): Promise<AdminPlanMutationResponse> {
    return api.mutate<AdminPlanMutationResponse>("/admin/plans", "POST", body);
  },

  /** `plan.change`. */
  updatePlan(
    api: AdminApi,
    id: string,
    body: AdminUpdatePlanRequest,
  ): Promise<AdminPlanMutationResponse> {
    return api.mutate<AdminPlanMutationResponse>(`/admin/plans/${id}`, "PATCH", body);
  },

  // ------------------------------------------------------------------- 6. reports
  reports(api: AdminApi, query: QueryInput, signal: AbortSignal): Promise<AdminReportsResponse> {
    return api.get<AdminReportsResponse>(`/admin/reports${qs(query)}`, signal);
  },

  /** `report.export` — the CSV body, downloaded through the step-up flow. */
  exportReportsCsv(api: AdminApi, query: QueryInput): Promise<DownloadResult> {
    return api.download(`/admin/reports/export.csv${qs(query)}`);
  },

  // ------------------------------------------------------- 7. settings and audit
  settings(api: AdminApi, signal: AbortSignal): Promise<AdminSettingsResponse> {
    return api.get<AdminSettingsResponse>("/admin/settings", signal);
  },

  /** `owner.session.revoke`. */
  revokeOwnerSessions(
    api: AdminApi,
    id: string,
    body: AdminOwnerSessionRevokeRequest,
  ): Promise<AdminOwnerSessionRevokeResponse> {
    return api.mutate<AdminOwnerSessionRevokeResponse>(
      `/admin/settings/owners/${id}/sessions/revoke`,
      "POST",
      body,
    );
  },

  audit(api: AdminApi, query: QueryInput, signal: AbortSignal): Promise<AdminAuditListResponse> {
    return api.get<AdminAuditListResponse>(`/admin/audit${qs(query)}`, signal);
  },
};
