import { resolve } from "node:path";
import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  type RouteConfig,
} from "@asteasolutions/zod-to-openapi";
import openapiTS, { COMMENT_HEADER, astToString } from "openapi-typescript";
import {
  CONTRACT_DOC_VERSION,
  CONTRACT_VERSION,
  OPERATIONS,
  type OperationDefinition,
} from "@dr-pargal/contracts";

const repoRoot = resolve(import.meta.dirname, "../../..");

export const OPENAPI_PATH = resolve(
  repoRoot,
  "packages/contracts/openapi.v1.json",
);
export const CLIENT_PATH = resolve(
  repoRoot,
  "packages/contracts/src/generated/openapi.ts",
);

const TAGS = [
  { name: "system", description: "Health and process endpoints." },
  { name: "auth", description: "Student identity, sessions, and registration consent." },
  { name: "consent", description: "Consent text versions and acceptance records." },
  { name: "app", description: "Installed-build configuration and the version gate." },
  { name: "catalog", description: "Student catalog: published courses, lesson order, and access truth." },
  { name: "entitlements", description: "Derived course access reads, student history, and subscription quotes." },
  { name: "devices", description: "Student device registry: active devices, cap, notice, and revocation." },
  { name: "admin", description: "Admin authentication; session cookie plus CSRF." },
];

function securityFor(
  operation: OperationDefinition,
): Array<Record<string, string[]>> {
  switch (operation.security) {
    case "none":
      return [];
    case "bearer":
      return [{ bearerAuth: [] }];
    case "admin":
      return [{ adminSession: [] }];
  }
}

type ZodSchemaLike = {
  _zod?: { def?: Record<string, unknown> };
  meta?: () => Record<string, unknown> | undefined;
};

const UNWRAP_CHILD_KEYS = [
  "innerType",
  "default",
  "prefault",
] as const;

const SCHEMA_CHILD_KEYS = [
  "element",
  "innerType",
  "valueType",
  "keyType",
  "left",
  "right",
  "in",
  "out",
  "catchall",
  "rest",
  "default",
  "prefault",
] as const;

function metaId(schema: unknown): string | undefined {
  if (!schema || typeof schema !== "object") return undefined;
  const meta = typeof (schema as ZodSchemaLike).meta === "function"
    ? (schema as ZodSchemaLike).meta!()
    : undefined;
  return meta && typeof meta.id === "string" ? meta.id : undefined;
}

/** The first named schema under a chain of optional/nullable/default wrappers. */
function namedRefTarget(
  schema: unknown,
): { id: string; schema: unknown } | undefined {
  const id = metaId(schema);
  if (id !== undefined) return { id, schema };
  const def = (schema as ZodSchemaLike | undefined)?._zod?.def;
  if (!def) return undefined;
  if (["nullable", "optional", "readonly", "nonoptional", ...UNWRAP_CHILD_KEYS].includes(def.type as string)) {
    return namedRefTarget(def.innerType);
  }
  return undefined;
}

/**
 * Collects base component schemas that are ever referenced through `.nullable()`.
 * zod-to-openapi 9.1.0 inherits `.meta({id})` through the nullable wrapper and
 * lets whichever use is generated first define the shared component: null-first
 * hoists nullability into the component, non-null-first renders a broken
 * `allOf` wrapper. Pre-registering just these targets from their non-nullable
 * base definitions keeps every other component in its natural order while the
 * nullable sites become `anyOf` after normalization.
 */
function collectNullableRefTargets(
  schema: unknown,
  targets: Map<string, unknown>,
  seen: Set<unknown>,
): void {
  if (!schema || typeof schema !== "object" || seen.has(schema)) return;
  seen.add(schema);
  const def = (schema as ZodSchemaLike)._zod?.def;
  if (def) {
    if (def.type === "nullable") {
      const target = namedRefTarget(def.innerType);
      if (target) {
        const existing = targets.get(target.id);
        if (existing !== undefined && existing !== target.schema) {
          throw new Error(`contracts-gen: duplicate nullable target ${target.id}`);
        }
        targets.set(target.id, target.schema);
      }
    }
    for (const key of SCHEMA_CHILD_KEYS) {
      collectNullableRefTargets(def[key], targets, seen);
    }
    if (def.shape !== undefined) {
      const shape =
        typeof def.shape === "function"
          ? (def.shape as () => Record<string, unknown>)()
          : (def.shape as Record<string, unknown>);
      for (const child of Object.values(shape)) collectNullableRefTargets(child, targets, seen);
    }
    if (Array.isArray(def.options)) {
      for (const child of def.options) collectNullableRefTargets(child, targets, seen);
    }
    if (Array.isArray(def.items)) {
      for (const child of def.items) collectNullableRefTargets(child, targets, seen);
    }
    if (typeof def.getter === "function") {
      collectNullableRefTargets((def.getter as () => unknown)(), targets, seen);
    }
  }
}

function collectOperationNullableRefTargets(): Map<string, unknown> {
  const targets = new Map<string, unknown>();
  const seen = new Set<unknown>();
  for (const operation of OPERATIONS) {
    for (const response of Object.values(operation.responses)) {
      if (response.schema) collectNullableRefTargets(response.schema, targets, seen);
    }
    if (operation.request?.body) collectNullableRefTargets(operation.request.body, targets, seen);
    if (operation.request?.query) collectNullableRefTargets(operation.request.query, targets, seen);
    if (operation.request?.params) collectNullableRefTargets(operation.request.params, targets, seen);
  }
  return targets;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * zod-to-openapi 9.1.0 renders a nullable reference to an already-registered
 * component as `allOf: [{$ref}, {type: [T, "null"]}]`. Under JSON Schema an
 * allOf requires both branches, so null is rejected. Rewrite it to the valid
 * `anyOf: [{$ref}, {type: "null"}]`; anything else with a nullable type is a
 * generator surprise and fails the build loudly.
 */
function normalizeNullableReferences(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeNullableReferences);
  if (!isRecord(value)) return value;
  if (Array.isArray(value.allOf)) {
    const keys = Object.keys(value);
    if (keys.length !== 1) {
      throw new Error(`contracts-gen: unexpected sibling keys on nullable allOf: ${keys.join(",")}`);
    }
    const branches = value.allOf;
    if (branches.length !== 2) {
      throw new Error(`contracts-gen: unexpected allOf branch count ${branches.length}`);
    }
    const [first, second] = branches;
    const secondType = isRecord(second) ? second.type : undefined;
    const nullableType =
      Array.isArray(secondType) &&
      secondType.includes("null") &&
      secondType.some((entry) => entry !== "null");
    if (
      isRecord(first) &&
      typeof first.$ref === "string" &&
      isRecord(second) &&
      Object.keys(second).length === 1 &&
      nullableType
    ) {
      return {
        anyOf: [
          normalizeNullableReferences(first),
          { type: "null" },
        ],
      };
    }
    if (
      (isRecord(first) && Array.isArray(first.type) && first.type.includes("null")) ||
      nullableType
    ) {
      throw new Error("contracts-gen: unexpected nullable allOf shape");
    }
  }
  const normalized: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    normalized[key] = normalizeNullableReferences(child);
  }
  return normalized;
}

function responsesFor(operation: OperationDefinition): RouteConfig["responses"] {
  const responses: RouteConfig["responses"] = {};
  for (const [status, definition] of Object.entries(operation.responses)) {
    const response: RouteConfig["responses"][string] = {
      description: definition.description,
    };
    if (definition.schema) {
      response.content = {
        "application/json": { schema: definition.schema },
      };
    }
    responses[status] = response;
  }
  return responses;
}

function requestFor(operation: OperationDefinition): Record<string, unknown> | undefined {
  if (!operation.request) {
    return undefined;
  }
  const request: Record<string, unknown> = {};
  if (operation.request.body) {
    request.body = {
      required: true,
      content: { "application/json": { schema: operation.request.body } },
    };
  }
  if (operation.request.query) {
    request.query = operation.request.query;
  }
  if (operation.request.params) {
    request.params = operation.request.params;
  }
  return request;
}

function parametersFor(
  operation: OperationDefinition,
): NonNullable<RouteConfig["parameters"]> {
  const parameters: NonNullable<RouteConfig["parameters"]> = [];
  if (operation.requiresCsrf) {
    parameters.push({
      in: "header",
      name: "X-CSRF-Token",
      required: true,
      schema: { type: "string", minLength: 32 },
      description: "Double-submit CSRF token from the admin session.",
    });
  }
  if (operation.idempotencyKey) {
    parameters.push({
      in: "header",
      name: "Idempotency-Key",
      required: false,
      schema: { type: "string", pattern: "^[A-Za-z0-9._~-]{16,128}$" },
      description:
        "Optional. The same key with the same body within 24 hours returns the stored response; a different body returns 409 IDEMPOTENCY_CONFLICT.",
    });
  }
  return parameters;
}

export function buildDocument(): Record<string, unknown> {
  const registry = new OpenAPIRegistry();

  registry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
  });
  registry.registerComponent("securitySchemes", "adminSession", {
    type: "apiKey",
    in: "cookie",
    name: "__Host-dpa_admin",
  });

  const nullableTargets = collectOperationNullableRefTargets();
  const componentDefinitions = [...nullableTargets].map(([, schema]) => ({
    type: "schema" as const,
    schema,
  }));

  for (const operation of OPERATIONS) {
    const request = requestFor(operation);
    const parameters = parametersFor(operation);
    registry.registerPath({
      method: operation.method,
      path: operation.path,
      operationId: operation.operationId,
      summary: operation.summary,
      tags: operation.tags,
      security: securityFor(operation),
      ...(request ? { request } : {}),
      ...(parameters.length > 0 ? { parameters } : {}),
      responses: responsesFor(operation),
    });
  }

  const generator = new OpenApiGeneratorV31([
    ...componentDefinitions,
    ...registry.definitions,
  ] as unknown as ConstructorParameters<typeof OpenApiGeneratorV31>[0]);
  const document = normalizeNullableReferences(
    generator.generateDocument({
      openapi: "3.1.0",
      info: {
        title: "Dr. Pargal Academy API",
        version: CONTRACT_DOC_VERSION,
        description:
          "Public v1 contract. Errors carry a stable code and a messageKey resolved by the Arabic and English i18n catalogs; no human-readable message is served.",
      },
      servers: [
        {
          url: "https://app.ahmedsaleh.pro",
          description: "Production endpoint (not live in Phase 1).",
        },
        {
          url: "http://127.0.0.1:9081",
          description: "Local loopback development endpoint.",
        },
      ],
      tags: TAGS,
    }),
  ) as Record<string, unknown>;

  document["x-contract-version"] = CONTRACT_VERSION;

  // Response-level error codes are contract facts; emit them as extensions.
  for (const operation of OPERATIONS) {
    const pathItem = (document.paths as Record<string, unknown> | undefined)?.[
      operation.path
    ] as Record<string, unknown> | undefined;
    const method = pathItem?.[operation.method] as
      | {
          responses?: Record<string, Record<string, unknown>>;
          [key: string]: unknown;
        }
      | undefined;
    if (!method?.responses) {
      continue;
    }
    for (const [status, definition] of Object.entries(operation.responses)) {
      if (definition.errorCode && method.responses[status]) {
        const codes = Array.isArray(definition.errorCode)
          ? definition.errorCode
          : [definition.errorCode];
        const [primary, ...rest] = codes;
        method.responses[status]["x-error-code"] = primary;
        if (rest.length > 0) {
          method.responses[status]["x-error-codes"] = codes;
        }
      }
    }
    if (operation.maxBodyBytes) {
      method["x-max-body-bytes"] = operation.maxBodyBytes;
    }
  }

  return document;
}

export function serializeDocument(document: unknown): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

export async function renderClient(document: unknown): Promise<string> {
  const ast = await openapiTS(document as Parameters<typeof openapiTS>[0]);
  return COMMENT_HEADER + astToString(ast);
}
