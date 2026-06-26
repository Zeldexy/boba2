import { useMemo } from "react";
import rawData from "../data/partners.json";
import type { Partner } from "../data/partners.types";

// Vite imports JSON statically — no network call needed.
const ALL_PARTNERS: Partner[] = (rawData as { partners: Partner[] }).partners;

/** Returns the full partner list and a lookup map by partner_id. */
export function usePartners() {
  const partnerMap = useMemo<Map<string, Partner>>(() => {
    const m = new Map<string, Partner>();
    for (const p of ALL_PARTNERS) m.set(p.partner_id, p);
    return m;
  }, []);

  return { partners: ALL_PARTNERS, partnerMap };
}
