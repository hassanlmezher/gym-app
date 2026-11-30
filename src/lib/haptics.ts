"use client";

/**
 * Light haptic tick. Android: Vibration API. iPhone (iOS 18+ Safari / home-screen apps):
 * toggling a native `<input type="checkbox" switch>` through its label fires the system haptic.
 * Silently does nothing anywhere else.
 */
let label: HTMLLabelElement | null = null;

function ensureSwitch() {
  if (label || typeof document === "undefined") return label;
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.id = "sl-haptic";
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  label = document.createElement("label");
  label.htmlFor = "sl-haptic";
  label.setAttribute("aria-hidden", "true");
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  wrap.append(input, label);
  document.body.append(wrap);
  return label;
}

export function haptic(kind: "tick" | "thud" = "tick") {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "thud" ? [18, 40, 28] : 10);
      return;
    }
    const l = ensureSwitch();
    l?.click();
    if (kind === "thud") setTimeout(() => l?.click(), 90);
  } catch {
    /* ignore */
  }
}
