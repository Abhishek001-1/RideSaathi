import type { Contact, LangCode } from "../api/types";
import { t } from "../utils/languages";
import { normalizePhone } from "../utils/phone";
import { Icon } from "./Icon";

export const MAX_CONTACTS = 3;

type ContactError = "invalidPhone" | "duplicatePhone" | "ownPhone" | null;

/** One problem per row (or null). A row left fully empty is fine: it is dropped on save. */
export function contactErrors(contacts: Contact[], passengerPhone: string): ContactError[] {
  const own = normalizePhone(passengerPhone);
  const seen = new Set<string>();
  return contacts.map((c) => {
    if (!c.name.trim() && !c.phone.trim()) return null;
    const phone = normalizePhone(c.phone);
    if (!phone) return "invalidPhone";
    if (own && phone === own) return "ownPhone";
    if (seen.has(phone)) return "duplicatePhone";
    seen.add(phone);
    return null;
  });
}

/** What gets saved: empty rows dropped, names trimmed, numbers normalised. */
export function cleanContacts(contacts: Contact[]): Contact[] {
  return contacts
    .filter((c) => c.name.trim() || c.phone.trim())
    .map((c) => ({ name: c.name.trim(), phone: normalizePhone(c.phone) ?? c.phone.trim() }));
}

/** Up to 3 trusted contacts in priority order: add, remove, move up. */
export function ContactsEditor({
  contacts,
  onChange,
  lang,
  passengerPhone,
  notified = [],
}: {
  contacts: Contact[];
  onChange: (contacts: Contact[]) => void;
  lang: LangCode;
  passengerPhone: string;
  notified?: string[];
}) {
  const ui = (key: Parameters<typeof t>[0]) => t(key, lang);
  const errors = contactErrors(contacts, passengerPhone);
  const update = (i: number, patch: Partial<Contact>) =>
    onChange(contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const remove = (i: number) => onChange(contacts.filter((_, j) => j !== i));
  const moveUp = (i: number) => {
    const next = [...contacts];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };

  return (
    <div className="contacts">
      <p className="muted small">{ui("contactsHint")}</p>
      {contacts.map((c, i) => {
        const error = errors[i];
        const phone = normalizePhone(c.phone);
        return (
          <div key={i} className="contact-card" role="group" aria-label={`${ui("trustedContacts")} ${i + 1}`}>
            <div className="contact-head">
              <span className="contact-rank" aria-hidden="true">
                {i + 1}
              </span>
              {phone && notified.includes(phone) && (
                <span className="status-badge ok">
                  <Icon name="check" size={14} /> {ui("contactInformed")}
                </span>
              )}
              <span className="contact-actions">
              {i > 0 && (
                <button type="button" className="icon-btn" aria-label={ui("moveUp")} title={ui("moveUp")} onClick={() => moveUp(i)}>
                  ↑
                </button>
              )}
              <button type="button" className="icon-btn" aria-label={ui("remove")} title={ui("remove")} onClick={() => remove(i)}>
                <Icon name="trash" size={18} />
              </button>
              </span>
            </div>
            <label>
              {ui("name")}
              <input value={c.name} onChange={(e) => update(i, { name: e.target.value })} maxLength={80} placeholder="e.g. Asha" />
            </label>
            <label>
              {ui("phone")}
              <input
                value={c.phone}
                onChange={(e) => update(i, { phone: e.target.value })}
                inputMode="tel"
                autoComplete="off"
                maxLength={20}
                placeholder="+91 98765 43210"
                aria-invalid={!!error}
              />
            </label>
            {error && <span className="field-error">{ui(error)}</span>}
          </div>
        );
      })}
      {contacts.length < MAX_CONTACTS && (
        <button type="button" className="btn btn-small" onClick={() => onChange([...contacts, { name: "", phone: "" }])}>
          + {ui("addContact")}
        </button>
      )}
    </div>
  );
}
