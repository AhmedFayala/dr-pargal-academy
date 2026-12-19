import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";

const mockPath = fileURLToPath(new URL("../../receipts/mock-api.mjs", import.meta.url));
const port = 19000 + (process.pid % 1000);
const base = `http://127.0.0.1:${port}`;
let child: ChildProcess | undefined;

async function waitForMock(): Promise<void> {
  const end = Date.now() + 10_000;
  while (Date.now() < end) {
    try {
      const response = await fetch(`${base}/__reset`, { method: "POST" });
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("mock api did not start");
}

type CourseList = {
  items: Array<{ id: string; slug: string; title: { ar: string; en: string }; hasAccess: boolean }>;
  nextCursor: string | null;
};

async function listCourses(limit: number, cursor?: string): Promise<CourseList> {
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set("cursor", cursor);
  const response = await fetch(`${base}/v1/courses?${query.toString()}`);
  expect(response.status).toBe(200);
  return (await response.json()) as CourseList;
}

beforeAll(async () => {
  child = spawn(process.execPath, [mockPath], {
    env: { ...process.env, MOCK_API_PORT: String(port) },
    stdio: "ignore",
  });
  await waitForMock();
});

afterAll(() => {
  child?.kill();
});

describe("receipt mock contract data", () => {
  test("course content is the medical specialty and includes the locked course", async () => {
    const page = await listCourses(100);
    expect(page.items).toHaveLength(3);
    expect(page.nextCursor).toBeNull();
    const text = JSON.stringify(page.items);
    expect(text).toMatch(/Psychiatry/i);
    expect(text).toMatch(/Neuroscience/i);
    expect(text).toMatch(/Behavioral Science/i);
    expect(text).not.toMatch(/grammar|نحو/i);
    expect(page.items.some((course) => course.hasAccess === false)).toBe(true);
  });

  test("pagination honours limit and traverses all three courses without hiding the locked one", async () => {
    const first = await listCourses(2);
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    const second = await listCourses(2, first.nextCursor ?? undefined);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const all = [...first.items, ...second.items];
    expect(new Set(all.map((course) => course.id)).size).toBe(3);
    expect(all.some((course) => course.hasAccess === false)).toBe(true);
  });

  test("course detail lessons use the same specialty", async () => {
    const page = await listCourses(100);
    const first = page.items[0];
    const response = await fetch(`${base}/v1/courses/${first?.id}`);
    expect(response.status).toBe(200);
    const detail = (await response.json()) as { lessons: Array<{ title: { ar: string; en: string } }> };
    expect(detail.lessons.length).toBeGreaterThan(0);
    expect(JSON.stringify(detail.lessons)).not.toMatch(/grammar|نحو/i);
  });
});
