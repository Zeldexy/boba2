import { useMemo } from "react";
import rawData from "../data/partners.json";
import type { Partner, PartnerProduct } from "../data/partners.types";
import type { Finding } from "../types";

const ALL_PARTNERS: Partner[] = (rawData as { partners: Partner[] }).partners;

// ─── Keyword → product matcher ────────────────────────────────────────────────
// Each known_gap string usually names a product or substance. We pick the
// product whose name or substances appear most in the gap text.

function bestProduct(partner: Partner, gapText: string): PartnerProduct {
  const q = gapText.toLowerCase();

  let best = partner.products[0]!;
  let bestScore = 0;

  for (const prod of partner.products) {
    let score = 0;
    // product name words
    for (const word of prod.name.toLowerCase().split(/\s+/)) {
      if (word.length > 3 && q.includes(word)) score += 2;
    }
    // substances
    for (const s of prod.substances) {
      if (q.includes(s.toLowerCase())) score += 3;
    }
    // compliance_streams
    for (const cs of prod.compliance_streams) {
      if (q.includes(cs.toLowerCase())) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = prod;
    }
  }

  return best;
}

// ─── Derive a regulation family label from the gap text ───────────────────────
// Scans for known acronyms; falls back to "Regulatory compliance".

const REGULATION_KEYWORDS: [RegExp, string][] = [
  [/\bREACH\b/i, "REACH — Regulation (EC) 1907/2006"],
  [/\bRoHS\b/i, "RoHS — Directive 2011/65/EU"],
  [/\bGPSR\b/i, "GPSR — Regulation (EU) 2023/988"],
  [/\bbattery passport\b/i, "EU Battery Regulation 2023/1542 — Art. 77"],
  [/\bbattery\b/i, "EU Battery Regulation 2023/1542"],
  [/\bRED\b|EN 18031\b/i, "RED — Directive 2014/53/EU"],
  [/\bmicro.?USB\b|common.?charger\b/i, "RED — Directive 2014/53/EU (common charger)"],
  [/\bPFAS\b|PFHxA\b/i, "REACH — SVHC Candidate List (PFAS/PFHxA)"],
  [/\bDEHP\b/i, "REACH / Toy Safety — DEHP restriction"],
  [/\bmercury\b/i, "RoHS — Directive 2011/65/EU (mercury, Annex II)"],
  [/\bcadmium\b/i, "RoHS — Directive 2011/65/EU (cadmium)"],
  [/\bToy Safety\b/i, "Toy Safety Directive 2009/48/EC"],
  [/\bWEEE\b/i, "WEEE — Directive 2012/19/EU"],
  [/\bESPR\b/i, "ESPR — Regulation (EU) 2024/1781"],
  [/\bPPWR\b/i, "PPWR — Regulation (EU) 2025/40"],
];

function deriveRegulation(gapText: string): string {
  for (const [re, label] of REGULATION_KEYWORDS) {
    if (re.test(gapText)) return label;
  }
  return "EU regulatory compliance";
}

// ─── Source URL for seeded gaps ───────────────────────────────────────────────

const SOURCE_URLS: [RegExp, string][] = [
  [/REACH|PFAS|PFHxA|SVHC/i, "https://echa.europa.eu/candidate-list-table"],
  [/RoHS|mercury|cadmium|lead/i, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32011L0065"],
  [/battery passport|Battery Reg/i, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R1542"],
  [/GPSR|child.?access/i, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R0988"],
  [/micro.?USB|common.?charger|RED|EN 18031/i, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32014L0053"],
  [/DEHP|Toy Safety/i, "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32009L0048"],
];

function deriveSourceUrl(gapText: string): string {
  for (const [re, url] of SOURCE_URLS) {
    if (re.test(gapText)) return url;
  }
  return "https://eur-lex.europa.eu";
}

// ─── Convert each known_gap into a Finding ────────────────────────────────────

function gapToFinding(
  partner: Partner,
  gapText: string
): Finding {
  const prod = bestProduct(partner, gapText);
  const regulation = deriveRegulation(gapText);
  const source_url = deriveSourceUrl(gapText);

  return {
    partner_id: partner.partner_id,
    company: partner.company,
    product_id: prod.product_id,
    product: prod.name,
    regulation,
    requirement: gapText,
    source_url,
    gap: gapText,
    deadline: null,
    severity: "high",
    recommended_action:
      "Review the identified compliance gap and consult the cited regulation for remediation steps.",
    alert: {
      channel: partner.contact.preferred_channel,
      to: partner.contact.email,
      message: `[${partner.partner_id}] ${partner.company}: ${gapText} — ${regulation}`,
    },
  };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/** Returns one high-severity Finding per known_gap entry in partners.json.
 *  These are always shown in All Findings and act as guaranteed data
 *  while the live assessment_service may not yet be running.
 */
export function useSeededFindings(): Finding[] {
  return useMemo(() => {
    const out: Finding[] = [];
    for (const partner of ALL_PARTNERS) {
      const gaps = partner.compliance_status?.known_gaps ?? [];
      for (const gap of gaps) {
        out.push(gapToFinding(partner, gap));
      }
    }
    return out;
  }, []); // partners.json is static — never changes at runtime
}
