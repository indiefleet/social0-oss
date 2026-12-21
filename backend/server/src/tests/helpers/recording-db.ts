/**
 * A drizzle-shaped fake for unit tests that need to see WHAT was asked, not
 * just answer it: every `db.select/insert/update/delete(...)` chain is recorded
 * and answered by `respond(stmt)`, with each `where(...)` rendered to real SQL
 * text + params by drizzle's own Postgres dialect.
 */
import { getTableName, type SQL, type Table } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

export type RecordedStatement = {
  kind: "select" | "insert" | "update" | "delete";
  table: string | null;
  /** SQL text of the WHERE clause (empty when none). */
  where: string;
  /** Bound parameters of the WHERE clause. */
  params: unknown[];
  /** `.set(...)` / `.values(...)` argument. */
  data: Record<string, unknown> | null;
  /** Columns passed to `.returning(...)`, if any. */
  returning: boolean;
};

const dialect = new PgDialect();

export function renderWhere(where: unknown): { sql: string; params: unknown[] } {
  if (!where) return { sql: "", params: [] };
  const q = dialect.sqlToQuery(where as SQL);
  return { sql: q.sql, params: q.params };
}

function tableName(t: unknown): string | null {
  try {
    return getTableName(t as Table);
  } catch {
    return null;
  }
}

export function createRecordingDb(
  respond: (stmt: RecordedStatement) => unknown[] | Promise<unknown[]>,
) {
  const log: RecordedStatement[] = [];

  function start(kind: RecordedStatement["kind"], table?: unknown) {
    const stmt: RecordedStatement = {
      kind,
      table: table ? tableName(table) : null,
      where: "",
      params: [],
      data: null,
      returning: false,
    };
    const chain: Record<string, unknown> = {};
    const self = new Proxy(chain, {
      get(_t, prop) {
        if (prop === "then") {
          log.push(stmt);
          const result = Promise.resolve(respond(stmt));
          return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => result.then(res, rej);
        }
        return (...args: unknown[]) => {
          switch (prop) {
            case "from":
            case "innerJoin":
            case "leftJoin":
              if (prop === "from") stmt.table = tableName(args[0]);
              break;
            case "where": {
              const r = renderWhere(args[0]);
              stmt.where = r.sql;
              stmt.params = r.params;
              break;
            }
            case "set":
            case "values":
              stmt.data = (args[0] ?? null) as Record<string, unknown> | null;
              break;
            case "returning":
              stmt.returning = true;
              break;
            default:
              break;
          }
          return self;
        };
      },
    });
    return self;
  }

  const db = {
    select: () => start("select"),
    insert: (t: unknown) => start("insert", t),
    update: (t: unknown) => start("update", t),
    delete: (t: unknown) => start("delete", t),
  };
  return { db, log };
}
