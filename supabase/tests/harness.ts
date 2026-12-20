// Runs the real migrations in an in-process Postgres (PGlite) and drives them through the real client adapter, as the real database roles.
// Only what Supabase itself provides (auth, storage, realtime schemas) is stubbed.
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { createApis, type Backend } from '../../src/services/supabase/adapter'

const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema realtime;
grant usage on schema public, auth, storage to anon, authenticated;
-- Supabase's own default: every new public table/function is open to the API roles. The migrations must lock this down themselves.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz, last_sign_in_at timestamptz, raw_user_meta_data jsonb default '{}');
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated;
create table realtime.sent (topic text, payload jsonb);
create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as $$ insert into realtime.sent values (topic, payload) $$;
create publication supabase_realtime;
`
const DIR = new URL('../migrations/', import.meta.url)
const MEDIA = 'https://test.supabase.co/storage/v1/object/public/media/'

export interface Session { sub: string | null; aal?: 'aal1' | 'aal2' }

export async function createTestDb(setupSql?: string) {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  if (setupSql) await db.exec(setupSql)
  else for (const f of readdirSync(DIR).filter((x) => x.endsWith('.sql')).sort()) {
    try { await db.exec(readFileSync(new URL(f, DIR), 'utf8')) } catch (e) { throw new Error(`${f}: ${(e as Error).message}`, { cause: e }) }
  }
  /** Runs one statement as the browser would: role + JWT claims, each in its own transaction. */
  async function as<T = Record<string, unknown>>(s: Session, sql: string, params: unknown[] = [], ip = '10.0.0.1') {
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)`,
        [s.sub ? JSON.stringify({ sub: s.sub, aal: s.aal ?? 'aal1' }) : '', JSON.stringify({ 'cf-connecting-ip': ip })])
      await tx.exec(`set local role ${s.sub ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })
  }
  async function addUser(email: string, fullName: string, confirmed = true, meta: object = {}) {
    const { rows } = await db.query<{ id: string }>(`insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, $2, $3) returning id`,
      [email, confirmed ? new Date().toISOString() : null, JSON.stringify({ full_name: fullName, ...meta })])
    return rows[0].id
  }
  /** The app's own service objects, talking to this database as `s`. */
  function client(s: Session, ip?: string) {
    const attempt = async (run: () => Promise<unknown>) => {
      try { return { data: await run(), error: null } } catch (e) { return { data: null, error: e as { code?: string; message: string } } }
    }
    const backend: Backend = {
      rpc: (fn, p) => attempt(async () => {
        if (!/^[a-z_]+$/.test(fn)) throw new Error(fn)
        return (await as<{ r: unknown }>(s, `select public.${fn}($1::jsonb) r`, [JSON.stringify(p)], ip))[0].r
      }),
      upload: (path) => attempt(() => as(s, `insert into storage.objects (bucket_id, name) values ('media', $1) on conflict (bucket_id, name) do update set name = excluded.name`, [path])),
      remove: (path) => attempt(() => as(s, `delete from storage.objects where bucket_id = 'media' and name = $1`, [path])),
      mediaBase: MEDIA, origin: 'https://nexora.test', authenticateInvitee: async () => 'ready',
    }
    return createApis(backend)
  }
  return { db, as, addUser, client }
}
