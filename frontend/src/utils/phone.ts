/**
 * Phone numbers as +<country><number> (E.164), the same rules as the server
 * (backend/app/services/phone.py). Numbers without a country code are taken as Indian.
 */

export type PhoneCheck = { ok: true; phone: string } | { ok: false; reason: "chars" | "length" | "indian" };

export function checkPhone(raw: string): PhoneCheck {
  const s = raw.trim();
  if (!s) return { ok: true, phone: "" };
  if (!/^[0-9+\-\s().]*$/.test(s)) return { ok: false, reason: "chars" };
  const digits = s.replace(/\D/g, "");
  let phone: string;
  if (s.startsWith("+")) phone = `+${digits}`;
  else if (s.startsWith("00")) phone = `+${digits.slice(2)}`;
  else if (digits.length === 11 && digits.startsWith("0")) phone = `+91${digits.slice(1)}`;
  else if (digits.length === 12 && digits.startsWith("91")) phone = `+${digits}`;
  else if (digits.length === 10) phone = `+91${digits}`;
  else return { ok: false, reason: "length" };
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return { ok: false, reason: "length" };
  if (phone.startsWith("+91") && !/^\+91[6-9]\d{9}$/.test(phone)) return { ok: false, reason: "indian" };
  return { ok: true, phone };
}

/** The normalised number, or null when it isn't a valid phone number. Empty stays "". */
export function normalizePhone(raw: string): string | null {
  const c = checkPhone(raw);
  return c.ok ? c.phone : null;
}

/** For a phone box with "+91" in front: +919876543210 → 98765 43210 (other countries as formatPhone). */
export function localPhone(phone: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `${m[1]} ${m[2]}` : formatPhone(phone);
}

/** +919876543210 → +91 98765 43210 (other countries are shown as stored). */
export function formatPhone(phone: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}
