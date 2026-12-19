// Opening a database: PGlite (Postgres in process) on a folder, or in memory for tests.
//
// While the design moves there are no migrations. The tables are created from schema.ts, and the
// database remembers a fingerprint of the schema it was made with. When schema.ts changes, open()
// refuses with SchemaChanged and the host rebuilds the database from files (the lab does this on its
// own). The schema is generated from schema.ts alone, never read back from the database: drizzle-kit's
// introspection does not work on PGlite 0.6, and a rebuild from files is the plan anyway.
import { PGlite } from "@electric-sql/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { sql } from "drizzle-orm";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { ROOT } from "./normalize";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema>;

export interface Opened {
  db: Db;
  close: () => Promise<void>;
}

export class SchemaChanged extends Error {
  constructor() {
    super("schema.ts changed since this database was made: rebuild it from files (`pnpm db:reset`)");
  }
}

/** The statements that create every table, and their fingerprint. */
export async function ddl(): Promise<{ statements: string[]; fingerprint: string }> {
  const empty = generateDrizzleJson({});
  const current = generateDrizzleJson(schema, empty.id);
  const statements = await generateMigration(empty, current);
  return { statements, fingerprint: hash(statements.join(";\n")) };
}

// FNV-1a: enough to notice a change, with nothing to install
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Open the database in `dataDir`, or in memory when no folder is given. */
export async function open(dataDir?: string): Promise<Opened> {
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  const { statements, fingerprint } = await ddl();
  await client.exec("create table if not exists _schema (fingerprint text not null)");
  const made = await client.query<{ fingerprint: string }>("select fingerprint from _schema");
  const was = made.rows[0]?.fingerprint;
  if (was && was !== fingerprint) {
    await client.close();
    throw new SchemaChanged();
  }
  if (!was) {
    await db.transaction(async (tx) => {
      for (const s of statements) await tx.execute(sql.raw(s));
      await tx.execute(sql`insert into _schema (fingerprint) values (${fingerprint})`);
    });
  }
  await seed(db);
  return { db, close: () => client.close() };
}

// the root kind is given, not proposed: every path ends at thing
async function seed(db: Db): Promise<void> {
  await db.insert(schema.actor).values({ id: "system", role: "system", name: "system" }).onConflictDoNothing();
  await db.insert(schema.kind).values({ id: ROOT, label: ROOT, level: "superordinate" }).onConflictDoNothing();
  await db
    .insert(schema.proposal)
    .values({ id: `kind:${ROOT}`, change: "kind_new", slot: `kind:${ROOT}`, subject: ROOT, status: "accepted" })
    .onConflictDoNothing();
}
