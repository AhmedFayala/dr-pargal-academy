import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  ERROR_CODES,
  OPERATIONS,
  type ErrorCode,
} from "@dr-pargal/contracts";
import {
  CLIENT_PATH,
  OPENAPI_PATH,
  buildDocument,
  renderClient,
  serializeDocument,
} from "./document.ts";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function digest(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

type OpenApi = {
  openapi: string;
  info: { version: string };
  paths: Record<
    string,
    Record<
      string,
      {
        operationId: string;
        responses: Record<
          string,
          { "x-error-code"?: ErrorCode; "x-error-codes"?: ErrorCode[] }
        >;
      }
    >
  >;
  components: {
    schemas: Record<
      string,
      { additionalProperties?: boolean; properties?: Record<string, unknown> }
    >;
    securitySchemes: Record<string, unknown>;
  };
  "x-contract-version": string;
};

function loadDocument(): OpenApi {
  return JSON.parse(read(OPENAPI_PATH)) as OpenApi;
}

describe("OpenAPI snapshot", () => {
  test("the committed document is exactly what the contract builds today", () => {
    const committed = read(OPENAPI_PATH);
    const built = serializeDocument(buildDocument());
    console.log(`openapi sha256=${digest(committed)}`);
    expect(committed).toBe(built);
  });

  test("the committed client is exactly what openapi-typescript derives today", async () => {
    const committed = read(CLIENT_PATH);
    const expected = await renderClient(JSON.parse(read(OPENAPI_PATH)));
    console.log(`client sha256=${digest(committed)}`);
    expect(committed).toBe(expected);
  });

  test("document is OpenAPI 3.1 with the contract version extension", () => {
    const doc = loadDocument();
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.version).toBe("1.0.0");
    expect(doc["x-contract-version"]).toBe("v1");
  });

  test("every operation is present exactly once with a unique operationId", () => {
    const doc = loadDocument();
    const found: string[] = [];
    for (const [path, item] of Object.entries(doc.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        if (method === "parameters") {
          continue;
        }
        found.push(operation.operationId);
        expect(
          OPERATIONS.some(
            (defined) =>
              defined.path === path &&
              defined.method === method &&
              defined.operationId === operation.operationId,
          ),
          `${method.toUpperCase()} ${path}`,
        ).toBe(true);
      }
    }
    expect(found.sort()).toEqual(
      OPERATIONS.map((operation) => operation.operationId).sort(),
    );
    expect(new Set(found).size).toBe(found.length);
  });

  test("every operation documents INTERNAL_ERROR and every error code appears", () => {
    const doc = loadDocument();
    const codes = new Set<string>();
    for (const item of Object.values(doc.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        if (method === "parameters") {
          continue;
        }
        expect(operation.responses["500"]?.["x-error-code"]).toBe(
          "INTERNAL_ERROR",
        );
        for (const response of Object.values(operation.responses)) {
          for (const code of response["x-error-codes"] ??
            (response["x-error-code"] ? [response["x-error-code"]] : [])) {
            codes.add(code);
          }
        }
      }
    }
    // STEP_UP_REQUIRED was reserved here while the SPA's error union was written
    // ahead of its first endpoint. The sensitive admin mutations of spec 0006 §4
    // now declare it on their 403, so the reservation is spent: the code appears in
    // the document and must never be reserved again.
    const RESERVED: ReadonlyArray<ErrorCode> = [];
    for (const code of RESERVED) {
      expect(codes.has(code), `${code} is documented and must leave RESERVED`).toBe(
        false,
      );
    }
    expect([...codes].sort()).toEqual(
      ERROR_CODES.filter((code) => !RESERVED.includes(code)).sort(),
    );
  });

  test("the error envelope is referenced by every error response", () => {
    const doc = loadDocument() as OpenApi & {
      paths: Record<
        string,
        Record<
          string,
          {
            responses: Record<
              string,
              { content?: { "application/json"?: { schema?: { $ref?: string } } } }
            >;
          }
        >
      >;
    };
    let checked = 0;
    for (const item of Object.values(doc.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        if (method === "parameters") {
          continue;
        }
        for (const response of Object.values(operation.responses)) {
          if (!(response as { "x-error-code"?: string })["x-error-code"]) {
            continue;
          }
          expect(response.content?.["application/json"]?.schema?.$ref).toBe(
            "#/components/schemas/ErrorResponse",
          );
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  test("no birth date field exists in the document", () => {
    const text = read(OPENAPI_PATH).toLowerCase();
    expect(text).not.toContain("birthdate");
    expect(text).not.toContain("birth_date");
    expect(text).not.toContain("date_of_birth");
  });

  test("request objects are strict (additionalProperties false)", () => {
    const doc = loadDocument();
    for (const name of [
      "RegisterRequest",
      "LoginRequest",
      "ConsentAcceptance",
      "AppConfigResponse",
      "DeviceInfo",
      "ErrorResponse",
    ]) {
      expect(doc.components.schemas[name]?.additionalProperties, name).toBe(
        false,
      );
    }
    expect(doc.components.schemas.RegisterRequest?.properties).not.toHaveProperty(
      "birthDate",
    );
  });

  test("security schemes and CSRF header are documented", () => {
    const doc = loadDocument();
    expect(doc.components.securitySchemes).toMatchObject({
      bearerAuth: { type: "http", scheme: "bearer" },
      adminSession: { type: "apiKey", in: "cookie", name: "__Host-dpa_admin" },
    });
    const logout = doc.paths["/v1/admin/auth/logout"]?.post as unknown as {
      parameters?: Array<{ name?: string; in?: string; required?: boolean }>;
    };
    expect(
      logout.parameters?.some(
        (parameter) =>
          parameter.name === "X-CSRF-Token" &&
          parameter.in === "header" &&
          parameter.required === true,
      ),
    ).toBe(true);
  });
  test("every POST operation documents an optional Idempotency-Key", () => {
    const doc = loadDocument() as OpenApi & {
      paths: Record<
        string,
        Record<
          string,
          {
            parameters?: Array<{
              name?: string;
              in?: string;
              required?: boolean;
              schema?: { pattern?: string };
            }>;
            "x-max-body-bytes"?: number;
            requestBody?: unknown;
          }
        >
      >;
    };
    const posts = OPERATIONS.filter((operation) => operation.method === "post");
    expect(posts.length).toBeGreaterThan(0);
    for (const operation of posts) {
      const item = doc.paths[operation.path]?.post;
      expect(item, operation.operationId).toBeDefined();
      const header = item?.parameters?.find(
        (parameter) => parameter.name === "Idempotency-Key",
      );
      // A POST either documents the header, or records why replay protection is
      // carried by something else. Silence is a failure: an omission must be a
      // decision, not an oversight.
      if (operation.idempotencyKey) {
        expect(header, operation.operationId).toBeDefined();
        expect(header?.in, operation.operationId).toBe("header");
        expect(header?.required, operation.operationId).toBe(false);
        expect(header?.schema?.pattern, operation.operationId).toBe(
          "^[A-Za-z0-9._~-]{16,128}$",
        );
      } else {
        expect(
          operation.noIdempotencyKeyReason?.trim().length ?? 0,
          `${operation.operationId} must record why it has no Idempotency-Key`,
        ).toBeGreaterThan(20);
        expect(header, operation.operationId).toBeUndefined();
      }
      if (item?.requestBody) {
        expect(item["x-max-body-bytes"], operation.operationId).toBeGreaterThan(
          0,
        );
      }
    }
  });

  test("register is non-enumerating in the document", () => {
    const doc = loadDocument() as OpenApi & {
      paths: Record<
        string,
        Record<
          string,
          {
            responses: Record<string, { "x-error-code"?: string }>;
          }
        >
      >;
    };
    const register = doc.paths["/v1/auth/register"]?.post;
    expect(register).toBeDefined();
    expect(register?.responses["201"]).toBeUndefined();
    expect(register?.responses["202"]).toBeDefined();
    expect(register?.responses["409"]?.["x-error-code"]).toBe(
      "IDEMPOTENCY_CONFLICT",
    );
    const text = read(OPENAPI_PATH);
    expect(text).not.toContain("EMAIL_TAKEN");
  });

  test("entitlement list is paginated with a bounded page size", () => {
    const doc = loadDocument() as OpenApi & {
      paths: Record<
        string,
        Record<
          string,
          {
            parameters?: Array<{
              name?: string;
              schema?: { default?: number; maximum?: number };
            }>;
          }
        >
      >;
    };
    const parameters = doc.paths["/v1/entitlements"]?.get?.parameters ?? [];
    const limit = parameters.find((parameter) => parameter.name === "limit");
    expect(limit?.schema?.default).toBe(20);
    expect(limit?.schema?.maximum).toBe(100);
    expect(
      parameters.some((parameter) => parameter.name === "cursor"),
    ).toBe(true);
  });

  test("the reset token is long and the verification code is six digits", () => {
    const doc = loadDocument() as OpenApi & {
      components: {
        schemas: Record<
          string,
          { properties?: Record<string, { pattern?: string }> }
        >;
      };
    };
    expect(
      doc.components.schemas.EmailVerificationRequest?.properties?.code?.pattern,
    ).toBe("^\\d{6}$");
    expect(
      doc.components.schemas.PasswordResetConfirmRequest?.properties?.token
        ?.pattern,
    ).toBe("^[A-Za-z0-9_-]{43,128}$");
  });
});

describe("B4 student entitlement document", () => {
  test("student entitlement surfaces are published without internal ledger fields", () => {
    const doc = loadDocument();
    expect(doc.paths["/v1/entitlements/history"]?.get?.operationId).toBe("listEntitlementHistory");
    expect(doc.paths["/v1/entitlements/{courseId}/subscription-quote"]?.get?.operationId).toBe(
      "studentSubscriptionQuote",
    );
    const historyProps = Object.keys(
      doc.components.schemas.EntitlementHistoryItem?.properties ?? {},
    );
    expect(historyProps).toContain("amountPaidPiastres");
    for (const forbidden of [
      "reason",
      "actorId",
      "actorType",
      "source",
      "externalRef",
      "idempotencyKey",
      "seq",
    ]) {
      expect(historyProps).not.toContain(forbidden);
    }
    expect(doc.components.schemas.StudentEntitlementSummary?.additionalProperties).toBe(false);
    expect(doc.components.schemas.EntitlementHistoryItem?.additionalProperties).toBe(false);
    expect(doc.components.schemas.StudentSubscriptionQuote?.additionalProperties).toBe(false);
  });
});

describe("nullable references", () => {
  type SchemaObject = Record<string, unknown>;
  type NullableDoc = {
    components: {
      schemas: Record<string, SchemaObject>;
    };
  };

  const NULL_REF = { type: "null" };

  function property(doc: NullableDoc, schema: string, prop: string): SchemaObject {
    const properties = doc.components.schemas[schema]?.properties as
      | Record<string, SchemaObject>
      | undefined;
    expect(properties, `${schema}.properties`).toBeDefined();
    return properties![prop]!;
  }

  function expectNullableRef(schema: SchemaObject, ref: string): void {
    expect(schema).toEqual({
      anyOf: [{ $ref: `#/components/schemas/${ref}` }, NULL_REF],
    });
  }

  test("shared components stay non-nullable", () => {
    const doc = loadDocument() as unknown as NullableDoc;
    for (const name of ["StudentPlanRef", "AdminPlanRef", "LocalizedMessage"]) {
      expect(doc.components.schemas[name]?.type, name).toBe("object");
    }
  });

  test("every nullable reference is an anyOf null branch, never a broken allOf", () => {
    const doc = loadDocument() as unknown as NullableDoc;
    expectNullableRef(property(doc, "EntitlementReadResponse", "plan"), "StudentPlan");
    expectNullableRef(property(doc, "EntitlementHistoryItem", "planBefore"), "StudentPlanRef");
    expectNullableRef(property(doc, "EntitlementHistoryItem", "planAfter"), "StudentPlanRef");
    expectNullableRef(property(doc, "StudentSubscriptionQuote", "planBefore"), "StudentPlanRef");
    expectNullableRef(property(doc, "AdminSubscriptionQuote", "planBefore"), "AdminPlanRef");
    expectNullableRef(property(doc, "AppConfigResponse", "message"), "LocalizedMessage");
  });

  test("non-null references stay plain refs to non-null components", () => {
    const doc = loadDocument() as unknown as NullableDoc;
    expect(property(doc, "StudentSubscriptionQuote", "planAfter")).toEqual({
      $ref: "#/components/schemas/StudentPlanRef",
    });
    expect(property(doc, "AdminSubscriptionQuote", "planAfter")).toEqual({
      $ref: "#/components/schemas/AdminPlanRef",
    });
    expect(property(doc, "StudentEntitlementSummary", "plan")).toEqual({
      $ref: "#/components/schemas/StudentPlan",
    });
  });

  test("the generated client models nullable references as null unions", () => {
    const client = read(CLIENT_PATH);
    expect(client).toContain(
      'planBefore: components["schemas"]["StudentPlanRef"] | null;',
    );
    expect(client).toContain(
      'planAfter: components["schemas"]["StudentPlanRef"] | null;',
    );
    expect(client).toContain(
      'planAfter: components["schemas"]["AdminPlanRef"];',
    );
  });
});

describe("generated client", () => {
  test("contains the operation paths and no birth date field", () => {
    const client = read(CLIENT_PATH);
    expect(client).toContain("export interface paths");
    expect(client).toContain("/v1/auth/register");
    expect(client).toContain("/v1/app/config");
    expect(client).toContain("/v1/admin/auth/login");
    expect(client.toLowerCase()).not.toContain("birthdate");
  });
});
