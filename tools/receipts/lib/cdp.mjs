/**
 * A minimal Chrome DevTools Protocol client over Node's built-in WebSocket.
 *
 * No dependency: Node 26 ships `WebSocket` and `fetch`, so the receipts drive the
 * host Chromium (`/usr/local/bin/chromium`) without adding Playwright to the repo.
 * One page target per client; commands are flattened onto the page session.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launchChromium({ port = 9333, binary = process.env.CHROMIUM_BIN ?? "chromium" } = {}) {
  const profile = await mkdtemp(join(tmpdir(), "dpa-receipts-"));
  const child = spawn(
    binary,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--font-render-hinting=none",
      "--disable-lcd-text",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );

  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += String(chunk);
  });

  const deadline = Date.now() + 20_000;
  let version = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) {
        version = await response.json();
        break;
      }
    } catch {
      /* not listening yet */
    }
    await sleep(120);
  }
  if (version === null) {
    child.kill("SIGKILL");
    throw new Error(`chromium did not open the debugging port: ${stderr.slice(-800)}`);
  }

  return {
    port,
    version,
    async newPage() {
      const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
      if (!response.ok) throw new Error(`could not open a page target: ${response.status}`);
      const target = await response.json();
      return Page.connect(target.webSocketDebuggerUrl);
    },
    async close() {
      child.kill("SIGTERM");
      await sleep(250);
      if (!child.killed) child.kill("SIGKILL");
      await rm(profile, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}

class Page {
  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    const page = new Page(socket);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Log.enable");
    return page;
  }

  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.consoleErrors = [];
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id !== undefined) {
        const entry = this.pending.get(message.id);
        if (entry === undefined) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(`${message.error.message} (${entry.method})`));
        else entry.resolve(message.result);
        return;
      }
      if (message.method === "Runtime.exceptionThrown") {
        const text = message.params?.exceptionDetails?.exception?.description
          ?? message.params?.exceptionDetails?.text
          ?? "unknown exception";
        this.consoleErrors.push(String(text).slice(0, 400));
      }
      if (message.method === "Log.entryAdded" && message.params?.entry?.level === "error") {
        this.consoleErrors.push(String(message.params.entry.text).slice(0, 400));
      }
      const handlers = this.listeners.get(message.method);
      if (handlers !== undefined) for (const handler of handlers) handler(message.params);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.socket.send(payload);
    });
  }

  once(method, timeoutMs = 15_000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), timeoutMs);
      const handler = (params) => {
        clearTimeout(timer);
        const list = this.listeners.get(method) ?? [];
        this.listeners.set(method, list.filter((item) => item !== handler));
        resolve(params);
      };
      this.listeners.set(method, [...(this.listeners.get(method) ?? []), handler]);
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (result.exceptionDetails !== undefined) {
      throw new Error(result.exceptionDetails.exception?.description ?? "evaluate failed");
    }
    return result.result.value;
  }

  async setViewport(width, height, { mobile = width < 768, deviceScaleFactor = 1 } = {}) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor,
      mobile,
      screenWidth: width,
      screenHeight: height,
    });
  }

  async setMedia(features) {
    await this.send("Emulation.setEmulatedMedia", { features });
  }

  async setCpuThrottle(rate) {
    await this.send("Emulation.setCPUThrottlingRate", { rate });
  }

  /** Loads `url` with the two persisted preferences seeded before any app script runs. */
  async load(url, { theme = "light", locale = "ar", timeoutMs = 20_000 } = {}) {
    const seed = await this.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `try { localStorage.setItem("dpa.admin.theme", ${JSON.stringify(theme)}); localStorage.setItem("dpa.admin.locale", ${JSON.stringify(locale)}); } catch (error) { void error; }`,
    });
    const loaded = this.once("Page.loadEventFired", timeoutMs);
    await this.send("Page.navigate", { url });
    await loaded;
    if (seed.identifier !== undefined) {
      await this.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: seed.identifier }).catch(
        () => undefined,
      );
    }
  }

  async waitFor(expression, { timeoutMs = 20_000, intervalMs = 100 } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await this.evaluate(`(() => { try { return Boolean(${expression}); } catch (error) { return false; } })()`)) {
        return true;
      }
      await sleep(intervalMs);
    }
    throw new Error(`timed out waiting for: ${expression}`);
  }

  async screenshot() {
    const shot = await this.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
      fromSurface: true,
    });
    return Buffer.from(shot.data, "base64");
  }

  async close() {
    this.socket.close();
  }
}

export { sleep };
