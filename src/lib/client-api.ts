"use client";

/**
 * Writes go straight to the API. If the phone is offline (or the gym Wi-Fi drops),
 * the write is queued in localStorage and replayed in order once the network is back.
 * Every endpoint is an idempotent upsert/delete, so replaying is safe.
 */
type Method = "POST" | "DELETE";
interface Queued {
  url: string;
  method: Method;
  body: unknown;
  at: number;
}

const KEY = "sl-outbox-v1";
const listeners = new Set<(n: number) => void>();

function read(): Queued[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
function write(q: Queued[]) {
  localStorage.setItem(KEY, JSON.stringify(q));
  listeners.forEach((l) => l(q.length));
}

export function pendingCount() {
  return typeof window === "undefined" ? 0 : read().length;
}
export function onOutboxChange(fn: (n: number) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function send(url: string, method: Method, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  if (res.status === 401) {
    window.location.href = "/lock";
    throw new ApiError("Locked", 401);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || "Something went wrong. Try again.", res.status);
  return data;
}

/** Returns { queued: true } when stored for later instead of sent. */
export async function mutate<T = unknown>(url: string, method: Method, body: unknown): Promise<T & { queued?: boolean }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    write([...read(), { url, method, body, at: Date.now() }]);
    return { queued: true } as T & { queued?: boolean };
  }
  try {
    return await send(url, method, body);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // network failure → queue
    write([...read(), { url, method, body, at: Date.now() }]);
    return { queued: true } as T & { queued?: boolean };
  }
}

let flushing = false;
export async function flushOutbox(): Promise<number> {
  if (flushing || typeof window === "undefined") return 0;
  flushing = true;
  let sent = 0;
  try {
    let q = read();
    while (q.length) {
      const item = q[0];
      try {
        await send(item.url, item.method, item.body);
      } catch (err) {
        if (!(err instanceof ApiError)) break; // still offline
        // server rejected it: drop it rather than block the queue forever
      }
      q = read().slice(1);
      write(q);
      sent++;
    }
  } finally {
    flushing = false;
  }
  return sent;
}
