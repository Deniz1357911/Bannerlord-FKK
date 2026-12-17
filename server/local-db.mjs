import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const migration = fileURLToPath(
  new URL("../drizzle/0000_campaign.sql", import.meta.url),
);
export function localDatabase(filename) {
  if (filename !== ":memory:")
    mkdirSync(dirname(resolve(filename)), { recursive: true });
  const sql = new DatabaseSync(filename);
  sql.exec(
    "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;",
  );
  if (
    !sql
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='revisions'",
      )
      .get()
  ) {
    sql.exec("BEGIN IMMEDIATE");
    try {
      if (
        !sql
          .prepare(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='revisions'",
          )
          .get()
      )
        sql.exec(readFileSync(migration, "utf8"));
      sql.exec("COMMIT");
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  }
  function statement(query, parameters = []) {
    return {
      bind: (...p) => statement(query, p),
      first: async () => sql.prepare(query).get(...parameters) || null,
      all: async () => ({ results: sql.prepare(query).all(...parameters) }),
      run: async () => run(),
      runSync: run,
    };
    function run() {
      return {
        meta: {
          changes: Number(sql.prepare(query).run(...parameters).changes),
        },
      };
    }
  }
  return {
    prepare: (q) => statement(q),
    batch: async (list) => {
      sql.exec("BEGIN IMMEDIATE");
      try {
        const results = list.map((s) => s.runSync());
        sql.exec("COMMIT");
        return results;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
    close: () => sql.close(),
  };
}
