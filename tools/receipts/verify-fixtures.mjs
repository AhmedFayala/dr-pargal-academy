/**
 * Validates every synthetic fixture against the built `@dr-pargal/contracts`
 * schemas, so a receipt that renders a section proves the shape the app parses is
 * the shape the contract names — not a shape invented by the stub.
 *
 * Usage: node tools/receipts/verify-fixtures.mjs [--json <path>]
 */
import { writeFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import * as C from "../../packages/contracts/dist/index.js";
import * as F from "./fixtures.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const args = process.argv.slice(2);
const jsonIndex = args.indexOf("--json");
const jsonPath = jsonIndex === -1 ? null : args[jsonIndex + 1];

const checks = [
  ["AdminSessionResponse", C.AdminSessionResponseSchema, F.session],
  ["AdminMeResponse", C.AdminMeResponseSchema, F.me],
  ["AdminLoginResponse", C.AdminLoginResponseSchema, F.login],
  ["AdminStepUpResponse", C.AdminStepUpResponseSchema, F.stepUp],
  ["AdminOverviewResponse", C.AdminOverviewResponseSchema, F.overview],
  ["AdminStudentListResponse", C.AdminStudentListResponseSchema, F.studentsList],
  ["AdminStudentDetailResponse", C.AdminStudentDetailResponseSchema, F.studentDetail(F.students[3].id)],
  ["AdminPaymentListResponse", C.AdminPaymentListResponseSchema, F.paymentsList],
  ["AdminPaymentDetail", C.AdminPaymentDetailSchema, F.paymentDetail(F.payments[2].orderId)],
  ["AdminCourseListResponse", C.AdminCourseListResponseSchema, F.coursesList],
  ["AdminCourseDetail", C.AdminCourseDetailSchema, F.courseDetail(F.courses[1].id)],
  ["AdminPlanListResponse", C.AdminPlanListResponseSchema, F.plansList],
  ["AdminReportsResponse", C.AdminReportsResponseSchema, F.reports(undefined, undefined)],
  ["AdminSettingsResponse", C.AdminSettingsResponseSchema, F.settings],
  ["AdminAuditListResponse", C.AdminAuditListResponseSchema, F.auditList],
];

const rows = [];
let failures = 0;
for (const [name, schema, value] of checks) {
  const result = schema.safeParse(value);
  if (!result.success) failures += 1;
  rows.push({
    schema: name,
    ok: result.success,
    issues: result.success
      ? []
      : result.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
  });
}

const report = {
  generatedBy: "tools/receipts/verify-fixtures.mjs",
  dataLabel: "SYNTHETIC — no student data, no real e-mail address (RFC 2606 .invalid)",
  checked: rows.length,
  failures,
  rows,
};

for (const row of rows) {
  const mark = row.ok ? "PASS" : "FAIL";
  process.stdout.write(`${mark}  ${row.schema}\n`);
  for (const issue of row.issues) process.stdout.write(`        ${issue}\n`);
}
process.stdout.write(`\n${rows.length - failures}/${rows.length} fixture shapes validate against @dr-pargal/contracts\n`);

if (jsonPath !== null) {
  await writeFile(normalize(jsonPath), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`wrote ${jsonPath}\n`);
}

if (failures > 0) process.exitCode = 1;
void HERE;
void join;
