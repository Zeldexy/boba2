import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Session, UserRole } from "../types";

// ─── Session options ──────────────────────────────────────────────────────────
// Mock auth. There is no static partner list any more: the selectable customer
// tenants are derived from whichever companies appear in the live findings, so
// the switcher always matches what the backend actually knows about.

export interface SessionOption {
  /** Stable select value: "admin" or the partner_id. */
  key: string;
  label: string;
  role: UserRole;
  partnerId: string | null;
}

export const ADMIN_SESSION: Session = {
  role: "admin",
  partnerId: null,
  displayName: "EcoComply Admin",
};

export const ADMIN_OPTION: SessionOption = {
  key: "admin",
  label: ADMIN_SESSION.displayName,
  role: "admin",
  partnerId: null,
};

/** Build the switcher options from the live company list (admin always first). */
export function buildSessionOptions(
  companies: { partnerId: string; company: string }[]
): SessionOption[] {
  return [
    ADMIN_OPTION,
    ...companies.map((c) => ({
      key: c.partnerId,
      label: c.company,
      role: "customer" as UserRole,
      partnerId: c.partnerId,
    })),
  ];
}

export function sessionForOption(opt: SessionOption): Session {
  return {
    role: opt.role,
    partnerId: opt.partnerId,
    displayName: opt.label,
  };
}

// ─── Context ──────────────────────────────────────────────────────────────────

interface SessionContextValue {
  session: Session;
  /** Stable key for the current session — "admin" or a partner_id. */
  sessionKey: string;
  setSession: (s: Session) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(ADMIN_SESSION);

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      sessionKey: session.partnerId ?? "admin",
      setSession,
    }),
    [session]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
