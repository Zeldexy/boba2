import { useState, useEffect, useCallback } from "react";
import { fetchRequirements, isEmptyStoreError } from "../api";
import type { Requirement } from "../types";

export interface UseRequirementsResult {
  requirements: Requirement[];
  loading: boolean;
  error: string | null;
  /** The extraction store is empty (503) — a refresh is needed. */
  empty: boolean;
  refresh: () => void;
}

/** Loads the in-force EU regulations from the extraction service. */
export function useRequirements(): UseRequirementsResult {
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRequirements()
      .then((data) => {
        if (cancelled) return;
        setRequirements(data);
        setEmpty(data.length === 0);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isEmptyStoreError(err)) {
          setRequirements([]);
          setEmpty(true);
          setError(null);
        } else {
          setError(
            err instanceof Error ? err.message : "Failed to load regulations"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return { requirements, loading, error, empty, refresh };
}
