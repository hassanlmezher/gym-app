"use client";

import { useRef } from "react";
import { exportBackup, importBackup, retryFailed, sync } from "@/lib/local-store";
import { useLocalState } from "./local-screens";
import { useToast } from "./toast";

const button = "press h-11 rounded-xl bg-surface-3 px-3 font-display text-[15px] font-bold uppercase text-chalk";

/** Where the data stands: saved on the phone, synced to the database, and backed up to a file. */
export function DataSection() {
  const { pending, failed, syncing, locked, lastSync } = useLocalState();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);

  const download = async () => {
    try {
      const backup = new File([JSON.stringify(await exportBackup())], `strengthlog-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: "application/json" });
      // the iPhone share sheet can save straight to Files / iCloud
      if (navigator.canShare?.({ files: [backup] })) return await navigator.share({ files: [backup] });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(backup);
      a.download = backup.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast({ text: "Couldn't make the backup.", tone: "error" });
    }
  };

  const restore = async (picked: File) => {
    try {
      const n = await importBackup(JSON.parse(await picked.text()));
      toast({ text: n ? `Restored ${n} missing ${n === 1 ? "entry" : "entries"}` : "Nothing was missing." });
    } catch {
      toast({ text: "Couldn't read that backup file.", tone: "error" });
    }
  };

  const status = pending ? `${pending} saved on this phone, waiting to sync` : "Everything is in the database";
  const when = lastSync ? `Last synced ${new Date(lastSync).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : "Not synced yet";

  return (
    <section className="mt-3 rounded-3xl bg-surface p-4">
      <h2 className="text-[15px] font-semibold">Your data</h2>
      <p className="mt-1 text-[13px] text-chalk-2">{locked ? "Unlock the app to sync. Nothing is lost." : status}</p>
      <p className="text-[13px] text-chalk-3">{when}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} onClick={() => void sync()} disabled={syncing}>
          {syncing ? "Syncing…" : "Sync now"}
        </button>
        <button className={button} onClick={() => void download()}>
          Save backup
        </button>
        <button className={button} onClick={() => file.current?.click()}>
          Restore
        </button>
        {failed > 0 && (
          <button className={button} onClick={() => void retryFailed()}>
            Retry {failed} refused
          </button>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) void restore(picked);
        }}
      />
    </section>
  );
}
