import { useState, useEffect, useCallback } from "react";
import { fetchFindings } from "../api";
import type { Finding } from "../types";

const POLL_MS = 30_000;

export interface UseFindingsResult {
  findings: Finding[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
  lastFetched: Date | null;
  /** Replace the table contents from an external source (e.g. POST /refresh). */
  applyFindings: (data: Finding[]) => void;
}

export function useFindings(): UseFindingsResult {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  const applyFindings = useCallback((data: Finding[]) => {
    setFindings(data);
    setError(null);
    setLoading(false);
    setLastFetched(new Date());
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchFindings()
      .then((data) => {
        if (!cancelled) {
          setFindings(data);
          setError(null);
          setLastFetched(new Date());
        }
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load findings");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  // Auto-poll every 30 s
  useEffect(() => {
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { findings, loading, error, refresh, lastFetched, applyFindings };
}
