"use client";

/**
 * The phone is the first home of every entry.
 * - A write is saved on the device (IndexedDB, plus a localStorage copy of the unsent queue)
 *   before anything touches the network.
 * - It leaves the queue only after the server confirms it. Nothing is ever dropped.
 * - Screens read the last server snapshot with the unsent writes applied on top.
 */
import { applyOp, type Op } from "./apply";
import type { Snapshot } from "./views";

interface Queue {
  /** bumps on every save, so the newer of the two copies wins */
  seq: number;
  outbox: Op[];
  /** refused by the server: kept for retry and backup */
  failed: Op[];
}
interface Stored extends Queue {
  base: Snapshot | null;
}

export interface LocalState {
  ready: boolean;
  data: Snapshot | null;
  pending: number;
  failed: number;
  syncing: boolean;
  /** the server wants the passcode again before it will accept entries */
  locked: boolean;
  lastSync: number | null;
}

const DB = "strengthlog";
const STORE = "kv";
const QUEUE_KEY = "sl-queue-v2";
const OLD_KEY = "sl-outbox-v1";
const SYNCED_KEY = "sl-last-sync";

const EMPTY: LocalState = { ready: false, data: null, pending: 0, failed: 0, syncing: false, locked: false, lastSync: null };
let state = EMPTY;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("strengthlog");

export const getState = () => state;
export const getServerState = () => EMPTY;
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function emit(patch: Partial<LocalState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/* ───────── storage ───────── */

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb() {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      // iOS can drop the connection in the background: reopen next time
      req.result.onclose = () => (dbPromise = null);
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode, { durability: "strict" });
    const req = run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

function readQueue(): Queue | null {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "null");
  } catch {
    return null;
  }
}

/** Throws if IndexedDB can't be read, so an unreadable copy is never overwritten with an empty one. */
async function load(): Promise<Stored> {
  const saved = (await idb<Stored | undefined>("readonly", (s) => s.get("state"))) ?? { seq: 0, base: null, outbox: [], failed: [] };
  const mirror = readQueue();
  return mirror && mirror.seq > saved.seq ? { ...saved, ...mirror } : saved;
}

async function save(next: Stored) {
  next.seq += 1;
  let mirrored = false;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify({ seq: next.seq, outbox: next.outbox, failed: next.failed } satisfies Queue));
    mirrored = true;
  } catch {
    localStorage.removeItem(QUEUE_KEY);
  }
  try {
    await idb("readwrite", (s) => s.put(next, "state"));
  } catch (e) {
    if (!mirrored) throw e; // neither copy took it: the caller must say so
  }
}

/** One writer at a time, across tabs. */
function locked<T>(name: string, fn: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request(name, fn) as Promise<T>;
  const run = (chains.get(name) ?? Promise.resolve()).then(fn);
  chains.set(name, run.catch(() => {}));
  return run;
}
const chains = new Map<string, Promise<unknown>>();

function publish(s: Stored) {
  emit({
    ready: true,
    data: s.base ? s.outbox.reduce(applyOp, s.base) : null,
    pending: s.outbox.length,
    failed: s.failed.length,
  });
}

async function update(change: (s: Stored) => void | Promise<void>) {
  await locked("sl-state", async () => {
    const s = await load();
    await change(s);
    await save(s);
    publish(s);
  });
  channel?.postMessage("changed");
}

const newOp = (url: string, method: Op["method"], body: unknown, at = Date.now()): Op => ({ id: `${at}-${Math.random().toString(36).slice(2, 10)}`, url, method, body, at });

/* ───────── writes ───────── */

/** Save on the phone, then try to send in the background. Throws only if the phone couldn't store it. */
export async function enqueue(url: string, method: Op["method"], body: unknown) {
  await update((s) => void s.outbox.push(newOp(url, method, body)));
  void sync();
}

/* ───────── sync ───────── */

async function call(url: string, init?: RequestInit) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const res = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store", signal: ctl.signal });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

let running: Promise<void> | null = null;
let again = false;

/** Send everything waiting, oldest first, then refresh the local copy from the database. */
export function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = locked("sl-sync", async () => {
    if (!navigator.onLine) return;
    emit({ syncing: true });
    for (;;) {
      const op = (await load()).outbox[0];
      if (!op) break;
      const { status, data } = await call(op.url, { method: op.method, headers: { "content-type": "application/json" }, body: JSON.stringify(op.body) });
      if (status === 401) return emit({ locked: true });
      // Only the API's own "ok" counts. Captive Wi-Fi pages, outages and timeouts keep it queued.
      const accepted = status === 200 && data?.ok === true;
      const refused = status === 400 && typeof data?.error === "string";
      if (!accepted && !refused) return;
      await update((s) => {
        s.outbox = s.outbox.filter((x) => x.id !== op.id);
        if (refused) s.failed.push({ ...op, error: data.error });
        else if (s.base) s.base = applyOp(s.base, op);
      });
    }
    const { status, data } = await call("/api/sync");
    if (status === 401) return emit({ locked: true });
    if (status !== 200 || data?.ok !== true || !Array.isArray(data.snapshot?.setLogs)) return;
    await update(async (s) => {
      const fresh = data.snapshot as Snapshot;
      const old = s.base;
      // If the database came back with less than the phone had, keep the old copy aside.
      if (old && (fresh.setLogs.length < old.setLogs.length || fresh.bodyweight.length < old.bodyweight.length)) {
        await idb("readwrite", (st) => st.put(old, `rescue-${Date.now()}`));
      }
      s.base = fresh;
    });
    const now = Date.now();
    localStorage.setItem(SYNCED_KEY, String(now));
    emit({ locked: false, lastSync: now });
  })
    .catch(() => {}) // network trouble: everything stays queued
    .finally(() => {
      running = null;
      emit({ syncing: false });
      if (again) {
        again = false;
        void sync();
      }
    });
  return running;
}

export async function retryFailed() {
  await update((s) => {
    s.outbox.push(...s.failed.map((op) => ({ ...op, error: undefined })));
    s.failed = [];
  });
  void sync();
}

/* ───────── backup ───────── */

export async function exportBackup() {
  const s = await load();
  const keys = await idb<IDBValidKey[]>("readonly", (st) => st.getAllKeys());
  const rescued: unknown[] = [];
  for (const key of keys) if (String(key).startsWith("rescue-")) rescued.push(await idb("readonly", (st) => st.get(key)));
  return { app: "strengthlog", exportedAt: new Date().toISOString(), data: s.base ? s.outbox.reduce(applyOp, s.base) : null, outbox: s.outbox, failed: s.failed, rescued };
}

/** Adds back anything in the file that is missing here. Never overwrites or deletes. */
export async function importBackup(file: unknown): Promise<number> {
  const f = file as { app?: string; data?: Snapshot | null; rescued?: Snapshot[] };
  if (f?.app !== "strengthlog") throw new Error("Not a StrengthLog backup.");
  let added = 0;
  await update((s) => {
    if (!s.base) throw new Error("Connect once before restoring.");
    const now = s.outbox.reduce(applyOp, s.base);
    const sets = new Set(now.setLogs.map((r) => `${r.date}:${r.programDayId}:${r.exerciseId}:${r.setNumber}`));
    const weights = new Set(now.bodyweight.map((r) => r.date));
    for (const snap of [f.data, ...(f.rescued ?? [])]) {
      for (const r of snap?.setLogs ?? []) {
        const key = `${r.date}:${r.programDayId}:${r.exerciseId}:${r.setNumber}`;
        if (sets.has(key)) continue;
        sets.add(key);
        s.outbox.push(newOp("/api/sets", "POST", r));
        added++;
      }
      for (const r of snap?.bodyweight ?? []) {
        if (weights.has(r.date)) continue;
        weights.add(r.date);
        s.outbox.push(newOp("/api/bodyweight", "POST", r));
        added++;
      }
    }
  });
  void sync();
  return added;
}

/* ───────── start ───────── */

let started = false;
export function startStore() {
  if (started) return;
  started = true;
  // ask the browser not to evict our storage
  void navigator.storage?.persist?.().catch(() => {});
  const refresh = () => void load().then(publish);
  channel?.addEventListener("message", refresh);
  window.addEventListener("online", () => void sync());
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void sync());
  setInterval(() => state.pending && void sync(), 30_000);
  emit({ lastSync: Number(localStorage.getItem(SYNCED_KEY)) || null });
  update((s) => {
    // carry over anything still queued by the previous version
    const old = JSON.parse(localStorage.getItem(OLD_KEY) || "[]") as Op[];
    s.outbox.unshift(...old.map((o) => newOp(o.url, o.method, o.body, o.at)));
  })
    .then(() => {
      localStorage.removeItem(OLD_KEY);
      return sync();
    })
    .catch(() => emit({ ready: true }));
}
