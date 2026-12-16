// The platform minimums in force now, read from the server (public_platform_minimums), so pages show the amounts the
// admin set on Finance → Minimum Amounts. Display only: the server enforces the same amounts on every payment.
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { FALLBACK_MINIMUMS, minimumsFromRows } from "./minimumAmounts";

export { FALLBACK_MINIMUMS };


const CACHE_MS = 5 * 60 * 1000;
let cached = null;      // { value, at }
let inFlight = null;


export async function fetchPlatformMinimums({ fresh = false } = {}) {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  if (!inFlight) {
    inFlight = (async () => {
      try {
        const { data, error } = await supabase.rpc("public_platform_minimums");
        if (error) throw error;
        const value = minimumsFromRows(data);
        cached = { value, at: Date.now() };
        return value;
      } catch {
        return cached?.value ?? { ...FALLBACK_MINIMUMS };
      } finally {
        inFlight = null;
      }
    })();
  }
  return inFlight;
}

/** React hook: the current minimums (the fallback until the server answers). */
export function usePlatformMinimums() {
  const [value, setValue] = useState(cached?.value ?? FALLBACK_MINIMUMS);
  useEffect(() => {
    let alive = true;
    fetchPlatformMinimums().then((v) => { if (alive) setValue(v); });
    return () => { alive = false; };
  }, []);
  return value;
}

export const formatNaira = (n) => "₦" + Number(n).toLocaleString("en-NG");
