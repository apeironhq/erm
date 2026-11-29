import { net } from "electron";

export type Internet = "checking" | "online" | "offline";

const PROBE = "https://api.github.com/zen";
const INTERVAL = 60_000;

export function watchInternet(onChange: (state: Internet) => void) {
  let state: Internet = "checking";
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;

  const set = (next: Internet) => {
    if (next === state) return;
    state = next;
    onChange(state);
  };

  const check = async () => {
    if (stopped) return;
    if (!net.isOnline()) {
      set("offline");
    } else {
      try {
        const res = await net.fetch(PROBE, { method: "HEAD", signal: AbortSignal.timeout(5000), cache: "no-store" });
        set(res.status < 500 ? "online" : "offline");
      } catch {
        set("offline");
      }
    }
    if (!stopped) timer = setTimeout(check, INTERVAL);
  };

  void check();

  return {
    current: () => state,
    recheck: () => {
      if (timer) clearTimeout(timer);
      void check();
    },
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}
