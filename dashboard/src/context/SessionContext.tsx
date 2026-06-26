import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import type { Session, UserRole } from "../types";
import rawData from "../data/partners.json";
import type { Partner } from "../data/partners.types";

const ALL_PARTNERS: Partner[] = (rawData as { partners: Partner[] }).partners;

// ─── Build sessions from the live partner list ────────────────────────────────
// Admin is always first; every partner becomes a customer session.
// Default customer is P001 (LumaNord Lighting GmbH) per the spec.

export const MOCK_SESSIONS: Record<string, Session> = (() => {
  const out: Record<string, Session> = {
    admin: { role: "admin", partnerId: null, displayName: "EcoComply Admin" },
  };
  for (const p of ALL_PARTNERS) {
    const key = `customer_${p.partner_id}`;
    out[key] = {
      role: "customer",
      partnerId: p.partner_id,
      displayName: p.company,
    };
  }
  return out;
})();

// ─── Context ──────────────────────────────────────────────────────────────────

interface SessionContextValue {
  session: Session;
  sessionKey: string;
  setRole: (key: string) => void;
  availableKeys: string[];
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  // Default customer = P001 when switching to Customer role.
  // Header dropdown defaults to "admin" on first load.
  const [sessionKey, setSessionKey] = useState<string>("admin");

  const session = MOCK_SESSIONS[sessionKey] ?? MOCK_SESSIONS["admin"]!;

  function setRole(key: string) {
    if (MOCK_SESSIONS[key]) setSessionKey(key);
  }

  return (
    <SessionContext.Provider
      value={{
        session,
        sessionKey,
        setRole,
        availableKeys: Object.keys(MOCK_SESSIONS),
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function labelForKey(key: string): string {
  return MOCK_SESSIONS[key]?.displayName ?? key;
}

export function roleForKey(key: string): UserRole {
  return MOCK_SESSIONS[key]?.role ?? "admin";
}
