import { useState, useEffect, useCallback } from "react";
import { fetchAlerts, isEmptyStoreError } from "../api";
import { POLL_MS } from "../config";
import type { AlertLog } from "../types";

export interface UseAlertsResult {
  alerts: AlertLog[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useAlerts(): UseAlertsResult {
  const [alerts, setAlerts] = useState<AlertLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetchAlerts()
      .then((data) => {
        if (cancelled) return;
        setAlerts(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Nothing dispatched yet is an empty log, not an error.
        if (isEmptyStoreError(err)) {
          setAlerts([]);
          setError(null);
        } else {
          setError(err instanceof Error ? err.message : "Failed to load alerts");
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

  return { alerts, loading, error, refresh };
}
