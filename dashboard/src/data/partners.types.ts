// ─── Typed mirror of dataset/partners.json ────────────────────────────────────

export interface PartnerContact {
  name: string;
  email: string;
  phone: string;
  preferred_channel: "email" | "sms" | "whatsapp";
}

export interface PartnerProduct {
  product_id: string;
  name: string;
  category: string;
  substances: string[];
  has_battery: boolean;
  battery_chemistry: string | null;
  battery_capacity_wh: number;
  battery_type: "none" | "portable" | "button_cell" | "lmt" | "industrial";
  has_radio: boolean;
  connector: "none" | "usb_c" | "micro_usb" | "barrel";
  packaging: string[];
  intended_use: "consumer" | "toy" | "industrial" | "medical";
  markets: string[];
  compliance_streams: string[];
}

export interface ComplianceStatus {
  certs_held: string[];
  known_gaps: string[];
}

export interface Partner {
  partner_id: string;
  company: string;
  hq_country: string;
  sells_in: string[];
  contact: PartnerContact;
  products: PartnerProduct[];
  compliance_status?: ComplianceStatus;
}

export interface PartnersJson {
  partners: Partner[];
}
