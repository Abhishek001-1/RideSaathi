import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { LangCode, Profile } from "../api/types";
import { ContactsEditor, cleanContacts, contactErrors } from "../components/ContactsEditor";
import { Icon, type IconName } from "../components/Icon";
import { LanguageGrid } from "../components/LanguageGrid";
import { Notice } from "../components/Notice";
import { OfflineModelCard } from "../components/OfflineModelCard";
import { OfflineSpeech, offlineSpeechTitle } from "../components/OfflineSpeech";
import { OutputToggle } from "../components/OutputToggle";
import { SafeWordTest } from "../components/SafeWordTest";
import { Sheet } from "../components/Sheet";
import { Switch } from "../components/Switch";
import { TopBar } from "../components/TopBar";
import { VoiceEnroll } from "../components/VoiceEnroll";
import { VoicePicker } from "../components/VoicePicker";
import { PhoneInput } from "../components/PhoneInput";
import { getPosition } from "../hooks/useGeolocation";
import { upgradeProfile, useApp } from "../state/AppContext";
import {
  ENGLISH_SCREENS_HINT,
  ENGLISH_SCREENS_LABEL,
  OTHER,
  applyDocumentLanguage,
  nativeName,
  safeWordStrong,
  setEnglishScreens,
  t,
} from "../utils/languages";
import { normalizePhone } from "../utils/phone";

type LangField = "passenger_lang" | "driver_lang";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h2 className="section-title">{title}</h2>
      <div className="card settings-card">{children}</div>
    </section>
  );
}

function Row({
  icon,
  label,
  value,
  onClick,
  to,
}: {
  icon: IconName;
  label: string;
  value?: ReactNode;
  onClick?: () => void;
  to?: string;
}) {
  const body = (
    <>
      <span className="row-icon">
        <Icon name={icon} />
      </span>
      <span className="row-label">{label}</span>
      {value && <span className="row-value">{value}</span>}
      <Icon name="forward" size={18} className="row-chevron" />
    </>
  );
  return to ? (
    <Link to={to} className="list-row">
      {body}
    </Link>
  ) : (
    <button type="button" className="list-row" onClick={onClick}>
      {body}
    </button>
  );
}

/** All settings on one screen. Edits go into a draft; a Save bar appears when something changed. */
export function Settings() {
  const { profile, saveProfile, status, notify } = useApp();
  const saved = upgradeProfile(profile!);
  const fromSaved = (): Profile => ({
    ...saved,
    safe_word_variants: saved.safe_word_variants ?? [],
    speak_to_driver: saved.speak_to_driver ?? false,
    english_screens: saved.english_screens ?? false,
  });
  const [draft, setDraft] = useState<Profile>(fromSaved);
  const [picking, setPicking] = useState<LangField | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const lang = draft.passenger_lang;
  // Preview the screen language while editing; leaving without saving restores the saved one.
  setEnglishScreens(draft.english_screens ?? false);
  useEffect(() => applyDocumentLanguage(draft.passenger_lang), [draft.passenger_lang, draft.english_screens]);
  const savedEnglish = saved.english_screens ?? false;
  const savedLang = saved.passenger_lang;
  useEffect(
    () => () => {
      setEnglishScreens(savedEnglish);
      applyDocumentLanguage(savedLang);
    },
    [savedEnglish, savedLang],
  );
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, lang, vars);
  const set = (patch: Partial<Profile>) => setDraft((d) => ({ ...d, ...patch }));
  // Only what the passenger edits; flags from the server don't make the draft "changed".
  const normalized = (p: Profile) =>
    JSON.stringify({
      ...p,
      safe_word_variants: p.safe_word_variants ?? [],
      speak_to_driver: p.speak_to_driver ?? false,
      english_screens: p.english_screens ?? false,
      device_id: undefined,
      notified_contacts: undefined,
    });
  const dirty = normalized(draft) !== normalized(saved);
  const name = draft.passenger_name ?? "";
  const phone = draft.passenger_phone ?? "";
  const contacts = draft.contacts ?? [];
  const ownPhone = normalizePhone(phone);
  const contactsValid = contactErrors(contacts, phone).every((e) => e === null);
  const valid = ownPhone !== null && contactsValid && safeWordStrong(draft.safe_word);

  const pickLanguage = (field: LangField, code: LangCode) => {
    setPicking(null);
    // Picking the other side's language swaps the pair instead of making them equal.
    const otherField: LangField = field === "passenger_lang" ? "driver_lang" : "passenger_lang";
    if (draft[otherField] === code) set({ [field]: code, [otherField]: draft[field] } as Partial<Profile>);
    else set({ [field]: code } as Partial<Profile>);
  };

  const cleaned = (): Profile => {
    const list = cleanContacts(contacts);
    return {
      ...draft,
      safe_word: draft.safe_word.trim(),
      passenger_name: name.trim(),
      passenger_phone: ownPhone ?? "",
      contacts: list,
      contact_name: list[0]?.name ?? "",
      contact_phone: list[0]?.phone ?? "",
    };
  };

  const save = async () => {
    setSaving(true);
    const p = cleaned();
    await saveProfile(p);
    setDraft(p); // Show the numbers as saved (+91…), so the Save bar goes away.
    setSaving(false);
    notify(ui("saved"));
  };

  /** The server reads the contact from the saved profile, so save first. */
  const sendTestAlert = async () => {
    setTesting(true);
    try {
      const p = cleaned();
      await saveProfile(p);
      setDraft(p);
      const pos = await getPosition(5000);
      await api.raiseSos({ trigger: "test", lat: pos?.lat, lng: pos?.lng });
      notify(ui("testAlertSent"));
    } catch {
      notify("Couldn't send the test alert. Check your connection.", "error");
    } finally {
      setTesting(false);
    }
  };

  const clearHistory = async () => {
    setConfirmClear(false);
    try {
      await api.deleteAllRides();
      notify(ui("deleted"));
    } catch {
      notify(ui("noConnection"), "error");
    }
  };

  return (
    <main className={`page settings ${dirty ? "has-savebar" : ""}`}>
      <TopBar back title={ui("settings")} />

      <Section title={ui("languages")}>
        <Row
          icon="user"
          label={ui("yourLanguage")}
          value={<span lang={draft.passenger_lang}>{nativeName(draft.passenger_lang, draft.passenger_lang_name)}</span>}
          onClick={() => setPicking("passenger_lang")}
        />
        <Row
          icon="globe"
          label={ui("driverLanguage")}
          value={<span lang={draft.driver_lang}>{nativeName(draft.driver_lang, draft.driver_lang_name)}</span>}
          onClick={() => setPicking("driver_lang")}
        />
        {draft.passenger_lang !== "en" && (
          <Switch checked={draft.english_screens ?? false} onChange={(v) => set({ english_screens: v })}>
            {ENGLISH_SCREENS_LABEL}
            <span className="muted small block">{ENGLISH_SCREENS_HINT}</span>
          </Switch>
        )}
      </Section>

      <Section title={ui("outputSection")}>
        <div className="settings-pad">
          <OutputToggle value={draft.output_mode} onChange={(m) => set({ output_mode: m })} lang={lang} />
          <p className="muted small">{draft.output_mode === "voice" ? ui("voiceModeHint") : ui("textModeHint")}</p>
        </div>
        {draft.output_mode === "text" && (
          <Switch checked={draft.speak_to_driver ?? false} onChange={(v) => set({ speak_to_driver: v })}>
            {ui("speakToDriverOpt")}
          </Switch>
        )}
      </Section>

      <Section title={ui("voiceTitle")}>
        <div className="settings-pad">
          <VoicePicker lang={lang} passengerLang={draft.passenger_lang} driverLang={draft.driver_lang} />
        </div>
      </Section>

      <Section title={ui("yourVoice")}>
        <div className="settings-pad">
          <VoiceEnroll lang={draft.passenger_lang} />
        </div>
      </Section>

      <Section title={offlineSpeechTitle(lang)}>
        <OfflineSpeech lang={lang} testLang={draft.passenger_lang} />
      </Section>

      <Section title={ui("aboutYou")}>
        <div className="settings-pad form">
          <p className="muted small">{ui("aboutYouHint")}</p>
          <label>
            {ui("yourName")}
            <input value={name} onChange={(e) => set({ passenger_name: e.target.value })} maxLength={80} autoComplete="name" placeholder="e.g. Aniket" />
          </label>
          <label>
            {ui("yourPhone")}
            <PhoneInput
              value={phone}
              onChange={(e) => set({ passenger_phone: e.target.value })}
              autoComplete="tel"
              aria-invalid={ownPhone === null}
            />
          </label>
          {ownPhone === null && <span className="field-error">{ui("invalidPhone")}</span>}
        </div>
      </Section>

      <Section title={ui("safety")}>
        <div className="settings-pad form">
          <p className="muted small">{ui("safetyHint")}</p>
          <h3 className="settings-subtitle">{ui("trustedContacts")}</h3>
          <ContactsEditor
            contacts={contacts}
            onChange={(c) => set({ contacts: c })}
            lang={lang}
            passengerPhone={phone}
            notified={saved.notified_contacts ?? []}
          />
          {cleanContacts(contacts).length === 0 && <Notice tone="warn">{ui("noContactWarn")}</Notice>}
          <label>
            {ui("safeWord")}
            <input
              value={draft.safe_word}
              onChange={(e) => set({ safe_word: e.target.value, safe_word_variants: [] })}
              maxLength={80}
              aria-invalid={!safeWordStrong(draft.safe_word)}
            />
          </label>
          <span className={safeWordStrong(draft.safe_word) ? "muted small" : "field-error"}>{ui("safeWordTwoWords")}</span>
          <SafeWordTest
            key={draft.safe_word.trim()}
            safeWord={draft.safe_word}
            passengerLang={draft.passenger_lang}
            driverLang={draft.driver_lang}
            variants={draft.safe_word_variants ?? []}
            onChange={(v) => set({ safe_word_variants: v })}
          />
          <button type="button" className="btn btn-outline" disabled={testing || !valid} onClick={() => void sendTestAlert()}>
            <Icon name="shield" size={18} /> {ui("sendTestAlert")}
          </button>
        </div>
        <Row icon="info" label={ui("sosLog")} to="/sos" />
      </Section>

      <Section title={ui("more")}>
        <Row icon="history" label={ui("rideHistory")} to="/history" />
      </Section>

      <Section title={ui("privacy")}>
        <div className="settings-pad">
          <p className="muted small">{ui("privacyNote")}</p>
        </div>
        <button type="button" className="list-row list-row-danger" onClick={() => setConfirmClear(true)}>
          <span className="row-icon">
            <Icon name="trash" />
          </span>
          <span className="row-label">{ui("clearHistory")}</span>
        </button>
      </Section>

      <Section title={ui("offlineTranslation")}>
        <OfflineModelCard lang={lang} />
      </Section>

      <Section title={ui("appStatus")}>
        <div className="settings-pad">
          {status?.notices.length ? (
            <ul className="status-list">
              {status.notices.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{status ? ui("allWorking") : "…"}</p>
          )}
          {status && <p className="muted small">RideSaathi {status.version}</p>}
        </div>
      </Section>

      {dirty && (
        <div className="savebar" role="region" aria-label={ui("unsaved")}>
          <span className="small">{ui("unsaved")}</span>
          <div className="row">
            <button type="button" className="btn btn-small" onClick={() => setDraft(fromSaved())}>
              {ui("cancel")}
            </button>
            <button type="button" className="btn btn-small btn-primary" disabled={!valid || saving} onClick={() => void save()}>
              <Icon name="check" size={18} /> {ui("save")}
            </button>
          </div>
        </div>
      )}

      {confirmClear && (
        <Sheet title={ui("clearHistoryQ")} onClose={() => setConfirmClear(false)}>
          <button type="button" className="btn btn-danger" onClick={() => void clearHistory()}>
            <Icon name="trash" size={18} /> {ui("delete")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
            {ui("cancel")}
          </button>
        </Sheet>
      )}

      {picking && (
        <Sheet title={ui(picking === "passenger_lang" ? "yourLanguage" : "driverLanguage")} onClose={() => setPicking(null)}>
          <LanguageGrid
            value={draft[picking]}
            // "Other" keeps the sheet open so the language's name can be typed.
            onChange={(c) => (c === OTHER ? set({ [picking]: c } as Partial<Profile>) : pickLanguage(picking, c))}
            otherName={draft[`${picking}_name`] ?? ""}
            onOtherName={(n) => set({ [`${picking}_name`]: n } as Partial<Profile>)}
          />
        </Sheet>
      )}
    </main>
  );
}
