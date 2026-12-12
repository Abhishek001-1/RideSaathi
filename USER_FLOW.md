# RideSaathi: User Flow

What happens at each step of using the app, and which model does the work.
Example: a **Hindi** passenger in Bengaluru with a **Kannada** driver.
For details, see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 1. First-time setup (Onboarding)

| Step | What the user does | What happens |
|---|---|---|
| 1 | Picks **their language** (Hindi) | The app's screens switch to Hindi |
| 2 | Picks the **driver's language** | GPS finds the nearest city → suggests Kannada (built-in city list, no AI) |
| 3 | Enters name and phone | Saved to the profile on the server (tied to an anonymous device ID, no login) |
| 4 | Sets the **safe word** and **trusted contacts** | Safe-word test checks that the phone can hear it |

A spoken setup guide talks the user through these steps (edge-tts voice, or the phone's own voice).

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

### Passenger speaks (Hindi → Kannada)

```
🎤 "Thoda jaldi chaliye, 200 rupaye denge"
 │
 ├─ 1. Mic + noise gate (phone): ignores horns, engine hum, rain
 ├─ 2. Speech → text
 │     Online:  Web Speech API (Google, via Chrome)
 │     Offline: IndicConformer (on the phone)
 ├─ 3. Silence for 1.2 s = sentence finished
 ├─ 4. Safe-word check → if matched, go to step 4 (SOS); nothing is translated
 ├─ 5. Translate Hindi → Kannada
 │     Online (server): phrasebook → Claude → Grok → Gemini → Groq (first that works)
 │     Offline (phone): IndicTrans2
 ├─ 6. Safety guards: did "200" survive? place names kept? If not → lower confidence, amber warning
 ├─ 7. Chat bubble shows Hindi + Kannada (+ reply suggestions for later)
 └─ 8. 🔊 Phone speaks the Kannada (phone voice, or edge-tts if the phone has no Kannada voice)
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

## Models at a glance

| Job | Online | Offline (after download) |
|---|---|---|
| Speech → text | Web Speech API; Gemini for regional languages; Whisper for browsers without speech recognition | IndicConformer (22 languages), Parakeet (English) |
| Translation | Phrasebook → Claude → Grok → Gemini → Groq | IndicTrans2 |
| Reply suggestions | Same AI call as the translation | None |
| Text → speech | Phone voice → edge-tts | Phone voice only |
| Who is speaking | Turn order + You \| Driver switch | Same |
| SOS messages | Twilio | Manual SMS link |
