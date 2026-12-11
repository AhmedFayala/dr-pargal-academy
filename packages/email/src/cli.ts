#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createChain } from "./chain.js";
import { emailConfigFromEnv, type EmailEnv } from "./config.js";
import { FileProviderLedger } from "./file-ledger.js";
import { DeliveryFailure, type ChainProvider } from "./types.js";

/**
 * Standalone alert/warm-up sender (ADR-0023 §5). It runs the same provider
 * chain as the worker with a file ledger, so alerting does not depend on the
 * database. It prints one JSON line and never prints a key or a destination.
 */

type Options = {
  envFiles: string[];
  stateFile: string;
  subject: string;
  text: string;
  onlyProvider?: string;
  id: string;
  source: string;
};

function parseArgs(argv: string[]): Options {
  const envFiles: string[] = [];
  let stateFile = "/var/lib/dr-pargal-email/state.json";
  let subject = "";
  let text = "";
  let onlyProvider: string | undefined;
  let id: string = randomUUID();
  let source = "alert";
  let stdin = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = (): string => {
      const value = argv[index + 1];
      if (value === undefined) throw new Error(`missing_value ${arg}`);
      index += 1;
      return value;
    };
    if (arg === "--env-file") envFiles.push(next());
    else if (arg === "--state-file") stateFile = next();
    else if (arg === "--subject") subject = next();
    else if (arg === "--text") text = next();
    else if (arg === "--only-provider" || arg === "--provider") onlyProvider = next().toLowerCase();
    else if (arg === "--id") id = next();
    else if (arg === "--source") source = next();
    else if (arg === "--stdin") stdin = true;
    else if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        "usage: drpargal-alert-send --env-file PATH [--env-file PATH] --state-file PATH " +
          "[--subject TEXT --text TEXT | --stdin] [--only-provider NAME] [--id UUID] [--source LABEL]\n",
      );
      process.exit(0);
    } else {
      throw new Error(`unknown_argument ${arg}`);
    }
  }

  if (stdin) {
    const payload = JSON.parse(readFileSync(0, "utf8")) as { subject?: unknown; text?: unknown };
    if (typeof payload.subject === "string") subject = payload.subject;
    if (typeof payload.text === "string") text = payload.text;
  }

  if (envFiles.length === 0) throw new Error("env_file_required");
  if (subject.trim() === "") throw new Error("subject_required");
  if (text.trim() === "") throw new Error("text_required");

  return {
    envFiles,
    stateFile,
    subject,
    text,
    ...(onlyProvider ? { onlyProvider } : {}),
    id,
    source,
  };
}

function parseEnvFile(path: string): EmailEnv {
  const values: EmailEnv = {};
  const body = readFileSync(path, "utf8");
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const name = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[name] = value.replaceAll("\\n", "\n");
  }
  return values;
}

function mergedEnv(paths: string[]): EmailEnv {
  const merged: EmailEnv = {};
  for (const path of paths) Object.assign(merged, parseEnvFile(path));
  return merged;
}

function positiveInteger(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function print(payload: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function main(): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    print({ status: "failed", kind: "usage", reason: error instanceof Error ? error.message : "bad_arguments" });
    return 2;
  }

  let env: EmailEnv;
  try {
    env = mergedEnv(options.envFiles);
  } catch (error) {
    print({ status: "failed", kind: "config", reason: error instanceof Error ? error.message : "env_file_unreadable" });
    return 2;
  }

  const destination = (env.DPA_ALERT_EMAIL_TO ?? "").trim();
  if (destination === "") {
    print({ status: "absent", reason: "DPA_ALERT_EMAIL_TO missing" });
    return 3;
  }

  env.DPA_EMAIL_FROM = (env.DPA_ALERT_EMAIL_FROM ?? env.DPA_EMAIL_FROM ?? "").trim();

  let config;
  try {
    config = emailConfigFromEnv(env);
  } catch (error) {
    print({ status: "failed", kind: "config", reason: error instanceof Error ? error.message : "config_invalid" });
    return 2;
  }

  let providers: ChainProvider[] = config.providers;
  if (options.onlyProvider) {
    providers = providers.filter((entry) => entry.provider.name === options.onlyProvider);
    if (providers.length === 0) {
      print({
        status: "absent",
        reason: `provider_not_configured ${options.onlyProvider}`,
        missing: config.missing,
      });
      return 3;
    }
  }

  if (providers.length === 0) {
    print({ status: "absent", reason: "no_provider_configured", missing: config.missing });
    return 3;
  }

  const chain = createChain({
    providers,
    ledger: new FileProviderLedger(options.stateFile),
    failureThreshold: positiveInteger(env.DPA_EMAIL_FAILURE_THRESHOLD, 3),
    cooldownSeconds: positiveInteger(env.DPA_EMAIL_CIRCUIT_COOLDOWN_SECONDS, 300),
    reservePercent: positiveInteger(env.DPA_EMAIL_CAP_RESERVE_PERCENT, 10),
    idempotentRetryDelayMs: positiveInteger(env.DPA_EMAIL_IDEMPOTENT_RETRY_DELAY_MS, 1_000),
    log: (line) => process.stderr.write(`${JSON.stringify({ ...line, source: options.source })}\n`),
  });

  try {
    const result = await chain.send({
      id: options.id,
      to: destination,
      subject: options.subject,
      text: options.text,
      outboxAttempt: 1,
    });
    print({
      status: "sent",
      provider: result.provider,
      message_id: result.messageId ?? null,
      attempts: result.attempts,
    });
    return 0;
  } catch (error) {
    if (error instanceof DeliveryFailure) {
      print({
        status: "failed",
        kind: error.kind,
        reason: error.message,
        attempts: error.attempts,
      });
      return 1;
    }
    print({
      status: "failed",
      kind: "unexpected",
      reason: error instanceof Error ? error.message.slice(0, 300) : "unknown_error",
    });
    return 1;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    print({ status: "failed", kind: "unexpected", reason: error instanceof Error ? error.message.slice(0, 300) : "unknown_error" });
    process.exitCode = 1;
  });
