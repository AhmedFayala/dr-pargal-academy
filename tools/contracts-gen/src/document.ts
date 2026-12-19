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

  const generator = new OpenApiGeneratorV31(registry.definitions);
  const document = generator.generateDocument({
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
  }) as unknown as Record<string, unknown>;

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
