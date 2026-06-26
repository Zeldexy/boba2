import { useState, useEffect, useCallback } from "react";
import { fetchAlerts } from "../api";
import type { AlertLog } from "../types";

const POLL_MS = 30_000;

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
        if (!cancelled) {
          setAlerts(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load alerts");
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
