import pg from "pg";
import { defaultStreams, defaultEmergencySections } from "../src/defaults.js";
export interface Database {
  query: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, any>[] }>;
}
let pool: pg.Pool | undefined;
export function productionDatabase(): Database {
  if (!process.env.DATABASE_URL)
    throw new Error("DATABASE_URL is not configured");
  pool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });
  return pool;
}
export async function initialize(db: Database) {
  for (const sql of `CREATE TABLE IF NOT EXISTS calendar_state(id integer PRIMARY KEY CHECK(id=1), revision integer NOT NULL DEFAULT 0, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
 CREATE TABLE IF NOT EXISTS calendar_sessions(token_hash text PRIMARY KEY, csrf text NOT NULL, credential_fingerprint text NOT NULL, expires_at timestamptz NOT NULL);
 CREATE TABLE IF NOT EXISTS calendar_login_limits(bucket text PRIMARY KEY, attempts integer NOT NULL, reset_at timestamptz NOT NULL);
 CREATE TABLE IF NOT EXISTS queue_checks(id text PRIMARY KEY, started timestamptz DEFAULT now(), completed timestamptz);
 CREATE TABLE IF NOT EXISTS push_keys(id integer PRIMARY KEY CHECK(id=1), keys jsonb NOT NULL);
 CREATE TABLE IF NOT EXISTS push_devices(id text PRIMARY KEY, subscription jsonb NOT NULL);
 CREATE TABLE IF NOT EXISTS notices(id text PRIMARY KEY, content jsonb NOT NULL, due timestamptz NOT NULL, published timestamptz);
 CREATE INDEX IF NOT EXISTS notice_due ON notices(due) WHERE published IS NULL;
 CREATE TABLE IF NOT EXISTS deliveries(notice text REFERENCES notices(id) ON DELETE CASCADE, device text NOT NULL, status text NOT NULL DEFAULT 'pending', attempts integer DEFAULT 0, available timestamptz DEFAULT now(), PRIMARY KEY(notice,device));
 CREATE TABLE IF NOT EXISTS calendar_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, action text NOT NULL, revision integer, created_at timestamptz NOT NULL DEFAULT now());`
    .split(";")
    .filter((sql) => sql.trim()))
    await db.query(sql);
  await db.query(
    "INSERT INTO calendar_state(id,data) VALUES(1,$1::jsonb) ON CONFLICT(id) DO NOTHING",
    [
      JSON.stringify({
        events: [],
        streams: defaultStreams,
        emergencySections: defaultEmergencySections,
      }),
    ],
  );
}
