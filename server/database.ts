import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg, { type Pool, type PoolClient } from "pg";

type Param = string | number | null;
type Row = Record<string, unknown>;

export interface SqlDatabase {
  readonly dialect: "sqlite" | "postgres";
  readonly orderColumn: "rowid" | "insertion_order";
  exec(sql: string): Promise<void>;
  statement(sql: string): {
    get(...params: Param[]): Promise<Row | undefined>;
    all(...params: Param[]): Promise<Row[]>;
    run(...params: Param[]): Promise<{ changes: number }>;
  };
}

export type DatabaseConnection =
  | { dialect: "sqlite"; native: DatabaseSync; sql: SqlDatabase; close: () => Promise<void> }
  | { dialect: "postgres"; native: Pool; sql: SqlDatabase; close: () => Promise<void> };

export function sqliteConnection(path: string): DatabaseConnection & { dialect: "sqlite" } {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const native = new DatabaseSync(path);
  native.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  return {
    dialect: "sqlite", native, sql: {
      dialect: "sqlite", orderColumn: "rowid",
      async exec(sql) { native.exec(sql); },
      statement(sql) {
        const statement = native.prepare(sql);
        return {
          async get(...params) { return statement.get(...params); },
          async all(...params) { return statement.all(...params); },
          async run(...params) { return { changes: Number(statement.run(...params).changes) }; },
        };
      },
    },
    async close() { native.close(); },
  };
}

export function postgresSql(client: Pool | PoolClient): SqlDatabase {
  return {
    dialect: "postgres", orderColumn: "insertion_order",
    async exec(sql) { await client.query(sql); },
    statement(sql) {
      // Repository SQL uses question marks only as bound parameter placeholders.
      let index = 0;
      const text = sql.replaceAll("?", () => `$${++index}`);
      return {
        async get(...params) { return (await client.query(text, params)).rows[0]; },
        async all(...params) { return (await client.query(text, params)).rows; },
        async run(...params) { return { changes: (await client.query(text, params)).rowCount ?? 0 }; },
      };
    },
  };
}

export function postgresConnection(url: string): DatabaseConnection & { dialect: "postgres" } {
  const native = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 5000 });
  native.on("error", () => process.stderr.write("An idle workspace database connection was closed unexpectedly.\n"));
  return { dialect: "postgres", native, sql: postgresSql(native), close: () => native.end() };
}

export async function withWorkspaceInitialization<T>(connection: DatabaseConnection, initialize: () => Promise<T>) {
  if (connection.dialect === "sqlite") return initialize();
  // The web functions and maintenance CLI may start against the same database.
  const lock = await connection.native.connect();
  try {
    await lock.query("BEGIN");
    await lock.query("SELECT pg_advisory_xact_lock($1)", [71104217]);
    const result = await initialize();
    await lock.query("COMMIT");
    return result;
  } catch (error) {
    await lock.query("ROLLBACK");
    throw error;
  } finally {
    lock.release();
  }
}

export function tableSyntax(db: SqlDatabase) {
  return db.dialect === "sqlite"
    ? { strict: " STRICT", insertionOrder: "" }
    : { strict: "", insertionOrder: "insertion_order BIGINT GENERATED ALWAYS AS IDENTITY," };
}
