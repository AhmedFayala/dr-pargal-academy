export { CONTRACT_DOC_VERSION, CONTRACT_VERSION, type ContractVersion } from "./version.js";

export {
  AppConfigQuerySchema,
  AppConfigResponseSchema,
  VersionGateSchema,
  type AppConfigQuery,
  type AppConfigResponse,
  type VersionGate,
} from "./app-config.js";

export {
  AdminLoginRequestSchema,
  AdminProfileSchema,
  AdminSessionResponseSchema,
  type AdminLoginRequest,
  type AdminProfile,
  type AdminSessionResponse,
} from "./admin-auth.js";

export {
  AuthSessionResponseSchema,
  AuthTokensSchema,
  DeviceInfoSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
  UserProfileSchema,
  type AuthSessionResponse,
  type AuthTokens,
  type DeviceInfo,
  type LoginRequest,
  type LogoutRequest,
  type MeResponse,
  type RefreshRequest,
  type RegisterRequest,
  type UserProfile,
} from "./auth.js";

export {
  CONSENT_TYPES,
  ConsentAcceptRequestSchema,
  ConsentAcceptResponseSchema,
  ConsentAcceptanceSchema,
  ConsentRecordSchema,
  ConsentRequirementSchema,
  ConsentRequirementsResponseSchema,
  ConsentTypeSchema,
  type ConsentAcceptRequest,
  type ConsentAcceptResponse,
  type ConsentAcceptance,
  type ConsentRecord,
  type ConsentRequirementsResponse,
} from "./consent.js";

export {
  EntitlementListResponseSchema,
  EntitlementParamsSchema,
  EntitlementReadResponseSchema,
  EntitlementSummarySchema,
  type EntitlementListResponse,
  type EntitlementReadResponse,
  type EntitlementSummary,
} from "./entitlements.js";

export {
  ERROR_CODES,
  ErrorCodeSchema,
  ErrorResponseSchema,
  VALIDATION_ISSUE_CODES,
  ValidationIssueSchema,
  errorMessageKey,
  errorResponse,
  isValidationIssueCode,
  toValidationIssues,
  type ErrorCode,
  type ErrorResponse,
  type ValidationIssue,
  type ValidationIssueCode,
} from "./errors.js";

export { HealthResponseSchema, type HealthResponse } from "./health.js";

export {
  OPERATIONS,
  type OperationDefinition,
  type OperationSecurity,
  type OperationTag,
  type ResponseDefinition,
} from "./operations.js";

export {
  AppPlatformSchema,
  ConsentTextVersionSchema,
  EmailSchema,
  IsoDateTimeSchema,
  LOCALES,
  LocaleSchema,
  PasswordSchema,
  SemverSchema,
  Sha256HexSchema,
  SlugSchema,
  UuidSchema,
  strictObject,
} from "./primitives.js";
