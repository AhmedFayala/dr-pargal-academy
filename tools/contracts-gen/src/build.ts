import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  CLIENT_PATH,
  OPENAPI_PATH,
  buildDocument,
  renderClient,
  serializeDocument,
} from "./document.ts";

const mode = process.argv[2];

function digest(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

async function artifacts(): Promise<{
  document: string;
  client: string;
}> {
  const document = serializeDocument(buildDocument());
  const client = await renderClient(JSON.parse(document) as unknown);
  return { document, client };
}

function write(path: string, contents: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents, "utf8");
}

async function main(): Promise<void> {
  const generated = await artifacts();

  if (mode === "generate") {
    write(OPENAPI_PATH, generated.document);
    write(CLIENT_PATH, generated.client);
    console.log(`openapi: ${OPENAPI_PATH} sha256=${digest(generated.document)}`);
    console.log(`client:  ${CLIENT_PATH} sha256=${digest(generated.client)}`);
    return;
  }

  if (mode !== "check") {
    console.error("usage: build.ts <generate|check>");
    process.exitCode = 2;
    return;
  }

  const committed = [
    { path: OPENAPI_PATH, expected: generated.document, label: "openapi" },
    { path: CLIENT_PATH, expected: generated.client, label: "client" },
  ];

  let failed = false;
  for (const artifact of committed) {
    if (!existsSync(artifact.path)) {
      console.error(`${artifact.label}: MISSING ${artifact.path}`);
      failed = true;
      continue;
    }
    const actual = readFileSync(artifact.path, "utf8");
    if (actual !== artifact.expected) {
      console.error(
        `${artifact.label}: DRIFT ${artifact.path} committed=${digest(actual)} expected=${digest(artifact.expected)}`,
      );
      failed = true;
      continue;
    }
    console.log(`${artifact.label}: OK sha256=${digest(actual)}`);
  }

  if (failed) {
    console.error("Run `pnpm contracts:generate` and commit the regenerated artifacts.");
    process.exitCode = 1;
  }
}

await main();
