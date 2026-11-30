"use client";

/** Writes are saved on the phone first and synced to the database when there is a connection. */
import { enqueue, getState } from "./local-store";

export class ApiError extends Error {}

/** Returns { queued: true } when there is no connection right now. */
export async function mutate(url: string, method: "POST" | "DELETE", body: unknown): Promise<{ queued: boolean }> {
  try {
    await enqueue(url, method, body);
  } catch {
    throw new ApiError("Couldn't save on this phone. Free up some storage and try again.");
  }
  return { queued: !navigator.onLine || getState().locked };
}
