import { afterAll, describe, expect, test } from "vitest";

type DbModule = typeof import("./client.js");
type SchemaModule = typeof import("./schema.js");

const url = process.env.DPA_SMOKE_DATABASE_URL;

async function loadModules(): Promise<{
  client: DbModule;
  schema: SchemaModule;
} | null> {
  try {
    const [client, schema] = await Promise.all([
      import("./client.js"),
      import("./schema.js"),
    ]);
    return { client, schema };
  } catch {
    return null;
  }
}

describe.skipIf(!url)("disposable PostgreSQL smoke", () => {
  const opened: Array<{ close: () => Promise<void> }> = [];

  afterAll(async () => {
    for (const item of opened) {
      await item.close();
    }
  });

  test("Drizzle writes and reads back a row whose id is a UUIDv7", async () => {
    const mods = await loadModules();
    expect(mods).not.toBeNull();

    const { createDb } = mods!.client;
    const { smokeItems } = mods!.schema;
    const handle = createDb(url!);
    opened.push(handle);

    await handle.sql`drop table if exists smoke_items`;
    await handle.sql`
      create table smoke_items (
        id uuid primary key default uuidv7(),
        label text not null,
        created_at timestamptz not null default now()
      )
    `;

    const inserted = await handle.db
      .insert(smokeItems)
      .values({ label: "increment-1" })
      .returning();

    const row = inserted[0];
    expect(row).toBeDefined();
    expect(row!.label).toBe("increment-1");

    const versionNibble = Number.parseInt(row!.id.charAt(14), 16);
    expect(versionNibble).toBe(7);

    const selected = await handle.db.select().from(smokeItems);
    expect(selected).toHaveLength(1);
    expect(selected[0]!.label).toBe("increment-1");
  });
});
