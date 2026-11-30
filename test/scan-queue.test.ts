// Merge scans: grouped, never lost while a scan runs, and limited per day.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AUTO_SCANS_PER_DAY, MERGE_WAIT_MINUTES, queueScan } from "../src/lib/scans";

type Row = { id: string; user_id: string; target: string; status: string; summary: { trigger: string }; created_at: string; not_before?: string | null };

// Just enough of the Supabase query builder for queueScan.
function fakeDb(rows: Row[] = []) {
  let next = rows.length;
  const query = (filters: ((r: Row) => boolean)[] = [], count = false) => {
    const api = {
      eq: (k: string, v: unknown) => query([...filters, (r) => (r as Record<string, unknown>)[k] === v], count),
      in: (k: string, vs: unknown[]) =>
        query([...filters, (r) => vs.includes(k === "summary->>trigger" ? r.summary.trigger : (r as Record<string, unknown>)[k])], count),
      gte: (k: string, v: string) => query([...filters, (r) => String((r as Record<string, unknown>)[k]) >= v], count),
      then: (resolve: (x: unknown) => void) => {
        const found = rows.filter((r) => filters.every((f) => f(r)));
        resolve(count ? { count: found.length } : { data: found });
      },
    };
    return api;
  };
  const db = {
    rows,
    from: () => ({
      select: (_cols: string, opts?: { count?: string }) => query([], Boolean(opts?.count)),
      update: (patch: Partial<Row>) => ({
        eq: (_k: string, id: string) => {
          Object.assign(rows.find((r) => r.id === id)!, patch);
          return Promise.resolve({ error: null });
        },
      }),
      insert: (row: Omit<Row, "id" | "created_at">) => ({
        select: () => ({
          single: () => {
            const r = { ...row, id: `s${++next}`, created_at: new Date().toISOString() } as Row;
            rows.push(r);
            return Promise.resolve({ data: { id: r.id }, error: null });
          },
        }),
      }),
    }),
  };
  return db as unknown as SupabaseClient & { rows: Row[] };
}

const app = { userId: "u1", installationId: 1, repo: "sam/app" };
const now = new Date("2026-12-01T12:00:00Z");

test("scan queue: a merge waits, and more merges group into the same scan", async () => {
  const db = fakeDb();
  const a = await queueScan(db, { ...app, trigger: "push", now });
  const later = new Date(now.getTime() + 3 * 60_000);
  const b = await queueScan(db, { ...app, trigger: "push", now: later });
  assert.equal(a, b, "one scan for the burst");
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].not_before, new Date(later.getTime() + MERGE_WAIT_MINUTES * 60_000).toISOString(), "the wait restarts");
});

test("scan queue: a merge during a running scan still gets scanned afterwards", async () => {
  const db = fakeDb([{ id: "r1", user_id: "u1", target: "sam/app", status: "running", summary: { trigger: "manual" }, created_at: now.toISOString() }]);
  const id = await queueScan(db, { ...app, trigger: "push", now });
  assert.notEqual(id, "r1");
  assert.equal(db.rows.filter((r) => r.status === "queued").length, 1);
  assert.equal(await queueScan(db, { ...app, trigger: "manual", now }), id, "Scan again joins the waiting scan");
  assert.equal(db.rows.find((r) => r.id === id)?.not_before, null, "and starts it now");
});

test("scan queue: merges stop after the daily limit, Scan again doesn't", async () => {
  const done = Array.from({ length: AUTO_SCANS_PER_DAY }, (_, i) => ({
    id: `d${i}`, user_id: "u1", target: "sam/app", status: "done", summary: { trigger: "push" },
    created_at: new Date(now.getTime() - (i + 1) * 3600_000).toISOString(),
  }));
  const db = fakeDb(done);
  assert.equal(await queueScan(db, { ...app, trigger: "push", now }), null);
  assert.ok(await queueScan(db, { ...app, trigger: "manual", now }));
});
