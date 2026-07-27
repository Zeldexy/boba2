import { useState, useEffect, useCallback } from "react";
import { fetchFindings, isEmptyStoreError } from "../api";
import { POLL_MS } from "../config";
import type { Finding } from "../types";

export interface UseFindingsResult {
  findings: Finding[];
  loading: boolean;
  /** A real failure. Null when the store is merely empty (503). */
  error: string | null;
  /** The backend returned 503 — no assessment run has been persisted yet. */
  empty: boolean;
  refresh: () => void;
  lastFetched: Date | null;
  /** Replace the table contents from an external source (e.g. POST /refresh). */
  applyFindings: (data: Finding[]) => void;
}

export function useFindings(): UseFindingsResult {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  const applyFindings = useCallback((data: Finding[]) => {
    setFindings(data);
    setError(null);
    setEmpty(data.length === 0);
    setLoading(false);
    setLastFetched(new Date());
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchFindings()
      .then((data) => {
        if (cancelled) return;
        setFindings(data);
        setError(null);
        setEmpty(data.length === 0);
        setLastFetched(new Date());
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // 503 = the store has not been populated yet; that is an empty state.
        if (isEmptyStoreError(err)) {
          setFindings([]);
          setEmpty(true);
          setError(null);
        } else {
          setError(err instanceof Error ? err.message : "Failed to load findings");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  useEffect(() => {
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { findings, loading, error, empty, refresh, lastFetched, applyFindings };
}
