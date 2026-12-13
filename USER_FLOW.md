# RideSaathi: User Flow

What happens at each step of using the app, and which model does the work.
Example: a **Hindi** passenger in Bengaluru with a **Kannada** driver.
For details, see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 1. First-time setup (Onboarding)

On first launch the mascot says hello (pre-recorded Hindi clip), then setup starts.

| Step | What the user does | What happens |
|---|---|---|
| 1 | Picks **their language** (Hindi) | The app's screens switch to Hindi |
| 2 | Picks the **driver's language** | GPS finds the nearest city → suggests Kannada (built-in city list, no AI) |
| 3 | Enters name and phone | Saved to the profile on the server (tied to an anonymous device ID, no login) |
| 4 | Adds **trusted contacts** and a **safe word** (2+ words) | **Safe-word test:** the user says the word; the phone's mis-hearings are saved so it is still caught. **Send test alert** checks that contacts really get the message |

A spoken setup guide talks the user through these steps (edge-tts voice, or the phone's own voice).
Everything can be changed later in **Settings**.

### Optional: get ready for offline use

In **Settings**, the user can download:

- **Offline speech** (IndicConformer + Parakeet, about 600 MB)
- **Offline translation**: the *Indian languages* pack and/or the *English* pack (IndicTrans2)

This needs Wi-Fi once. Without these, the app still works online but can't translate free-form speech when
the connection drops.

---

## 2. Starting a ride (Home)

1. The passenger says the destination: *"Mujhe Forum Mall jaana hai"*.
2. **Speech → text:** the browser's speech recognition (Web Speech API).
3. **Translate:** the server's phrasebook matches the pattern → *"ಫೋರಮ್ ಮಾಲ್‌ಗೆ ಹೋಗಬೇಕು"*. No AI needed.
4. The phone speaks it in Kannada and shows a full-screen **Driver Card**.
5. The ride is created on the server. **Offline:** it's created on the phone only (a "local ride").

---

## 3. The conversation (Ride screen)

The app listens to one person at a time: **passenger → driver → passenger …** After every clear message, the
turn passes to the other person. The **You | Driver** switch corrects it if needed.

The passenger picks how translations come out:

- **Voice:** every translation is spoken aloud.
- **Text:** nothing is spoken automatically; the passenger shows the screen to the driver. (Optional:
  "speak my words to the driver" still speaks the passenger's side.)

A key button shows the safe word for a few seconds if the passenger forgets it; it hides itself at once so the
driver can't read it.

### Passenger speaks (Hindi → Kannada)

```
🎤 "Thoda jaldi chaliye, 200 rupaye denge"
 │
 ├─ 1. Mic + noise gate (phone): browser noise suppression, then our own check
 │     (voice pitch, vowel frequencies 300–3400 Hz, 8 dB above road noise) ignores horns, engine hum, rain
 ├─ 2. Speech → text
 │     Online:  Web Speech API (Google, via Chrome)
 │     Offline: IndicConformer (on the phone)
 ├─ 3. Pause = sentence finished
 │     Online: 1.2 s with no new words · Regional or offline: 0.8 s of quiet
 ├─ 4. Safe-word check → if matched, go to section 4 (SOS); nothing is translated
 ├─ 5. Translate Hindi → Kannada
 │     Online (server): phrasebook → Claude → Grok → Gemini → Groq (first that works)
 │       The phrasebook only answers an exact quick-phrase sentence; other wording goes to the AI
 │     Offline (phone): IndicTrans2
 ├─ 6. Safety guards: did "200" survive? place names kept?
 │     Number changed → confidence 0.4 + "A number may have changed" · place lost → 0.55
 │     Below 0.6 → amber border on the bubble
 ├─ 7. Chat bubble shows Hindi + Kannada (+ reply suggestions for later)
 └─ 8. 🔊 Voice mode: phone speaks the Kannada (phone voice, or edge-tts if the phone has no Kannada voice)
```

The turn then passes to the **driver**.

### Driver replies (Kannada → Hindi)

```
🎤 "ಸರಿ ಮೇಡಂ, ಟ್ರಾಫಿಕ್ ಜಾಸ್ತಿ ಇದೆ"
 │
 ├─ Same pipeline, now listening in Kannada
 ├─ Translated Kannada → Hindi: "ठीक है मैडम, ट्रैफिक बहुत है"
 ├─ 🔊 Spoken to the passenger in Hindi
 └─ Reply suggestions appear for the passenger, e.g. "कोई बात नहीं" / "दूसरा रास्ता लीजिए"
```

The passenger can tap a suggestion (sent instantly, already translated), tap a **quick phrase**, or **type**.
The turn passes back to the passenger, and so on.

### Special cases

| Situation | What happens |
|---|---|
| Speech unclear | Not guessed: shows "Couldn't hear clearly" and an **Ask to repeat** button |
| Driver speaks a regional language (e.g. Chhattisgarhi) | Speech is recorded as a clip → server → **Gemini** writes it down → translated by AI |
| Browser has no speech recognition (e.g. Firefox) | Tap to record → server **Whisper** (Groq on the live demo) writes it down and detects the language, which decides who spoke |
| Phone has no voice for the language | The server's edge-tts voice is used instead; offline, the text is only shown |
| Driver names a fare | Amount is highlighted; the passenger can confirm it |
| Passenger says "stop here" | The ride ends (can be undone) |
| Connection drops mid-ride | Switches to the on-device models (if downloaded); otherwise asks to download them |

---

## 4. SOS

Three ways to raise it, all silent to the driver:

1. **Say the safe word** (either person's turn; checked on the phone and the server)
2. **Hold the shield** button for 2 s
3. **Type** the safe word

Then:

```
Alert raised
 ├─ GPS location sent, refreshed every 30 s
 ├─ Twilio: SMS + WhatsApp to trusted contacts, with a live tracking link
 ├─ Twilio: phone calls, "press 1 to confirm", retries, then the next contact
 └─ Contacts open /track/<link> → live map (OpenStreetMap)

"I'm safe" → alert cancelled, contacts told
```

Without internet: the app opens an SMS / WhatsApp message with a map pin for the passenger to send by hand.

---

## 5. After the ride

- **Summary:** the conversation and the phrases the passenger learned.
- **History:** past rides, which can be deleted one at a time or all at once.

---

## Languages

| Group | Languages | How they are heard |
|---|---|---|
| **Official (23)** | Hindi, English, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Urdu, Punjabi, Odia, Assamese, Nepali, Konkani, Maithili, Sanskrit, Sindhi; beta: Kashmiri, Dogri, Bodo, Manipuri, Santali | Browser speech recognition; offline: IndicConformer / Parakeet |
| **Regional (20, beta)** | Through Hindi: Bhojpuri, Rajasthani, Haryanvi, Chhattisgarhi, Magahi, Awadhi, Bundeli, Garhwali, Kumaoni, Bhili, Gondi, Ho, Mundari, Kurukh. Through Kannada: Tulu, Kodava. Through English: Khasi, Garo, Mizo. Through Bengali: Kokborok | Recorded clip → **Gemini** on the server; offline and for voices, the language in brackets is used |
| **Other** | Any language the user types in | English recognition, AI translation only, not offline |

Recognition is strongest for Hindi, English, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam and
Urdu, which also have server voices.

---

## Models at a glance

| Job | Online | Offline (after download) |
|---|---|---|
| Noise filtering | Browser noise suppression + our own speech gate | Same |
| Speech → text | Web Speech API; Gemini for regional languages; Whisper (Groq / OpenAI) for browsers without speech recognition | IndicConformer 600M (22 languages), Parakeet 110M (English) |
| Translation | Phrasebook → Claude → Grok → Gemini → Groq | IndicTrans2 (three distilled models) |
| Safety checks | Numbers, place names, script cleanup | Numbers only |
| Reply suggestions | Same AI call as the translation | None |
| Text → speech | Phone voice → edge-tts (10 languages) | Phone voice only |
| Who is speaking | Turn order + You \| Driver switch | Same |
| SOS messages | Twilio | Manual SMS link |

Each model's size, licence and processing steps: [ARCHITECTURE.md](ARCHITECTURE.md), sections 2.1 and 3.0, or
the visual version in [docs/architecture.html](docs/architecture.html).
