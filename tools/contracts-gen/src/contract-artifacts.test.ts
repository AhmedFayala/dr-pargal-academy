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
        responses: Record<string, { "x-error-code"?: ErrorCode }>;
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
          if (response["x-error-code"]) {
            codes.add(response["x-error-code"]);
          }
        }
      }
    }
    expect([...codes].sort()).toEqual([...ERROR_CODES].sort());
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
