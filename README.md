# RideSaathi

**A voice-first, multilingual companion for auto and cab rides in India.**

A Hindi speaker in Bengaluru, a Kannada speaker in Delhi, a Tamil speaker in Hyderabad: when the passenger and
driver don't share a language, destinations get lost, fares get disputed, and riding alone at night feels
unsafe. The passenger holds the phone and speaks naturally. RideSaathi translates each finished sentence for the
other person, by voice or on screen. It keeps landmarks and rupee amounts exactly as spoken.

It does not book rides or show prices. It only helps two people understand each other.

---

## Quick start

```bash
docker compose up --build
```

Open **http://localhost:3000**. No keys and no `.env` file are needed.

> Use Chrome or Edge for built-in speech recognition. Mic and location work on `localhost` (or HTTPS).

**No microphone?** Type where you're going on the home screen, and type messages in the ride screen.

### Optional keys

Copy `.env.example` to `.env` and set:

| Variable | What it switches on | Without it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Free-form, code-mixed translation with Claude (`claude-opus-5-5`, low effort for speed) | Phrasebook translation still works: quick phrases, destination cards, nav turns. Free-form lines show "Translation key not set" |
| `STT_API_KEY` | Server speech-to-text (any Whisper-compatible endpoint) for browsers without built-in recognition. It also auto-detects the language | Browser speech recognition is used |
| `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` | With `TWILIO_SMS_FROM` / `TWILIO_WHATSAPP_FROM`: real SMS, WhatsApp and SOS calls to trusted contacts | Messages and calls are only logged |

---

## What it does (the Round 1 flow)

| Step | What happens |
|---|---|
| **Setup** | Pick your language from large buttons written in each script; every later screen is in that language. GPS pre-selects the driver language from the nearest city (Bengaluru → Kannada, Chennai → Tamil, Pune → Marathi, Kochi → Malayalam, …) and warns if the phone has no voice for it. Add a trusted contact and a safe word (default *"blue umbrella"*), **say the safe word once to test it**, and send a test alert. **Teach it your voice** (about 8 s of speech; the voiceprint stays on the phone). Choose Voice or Text output. Everything can be changed later on the **Settings** screen |
| **Destination** | Tap the big mic and say *"Mujhe Koramangala Forum Mall ke paas jaana hai"*. The app shows **You said / Driver will hear**, with Speak or Say again |
| **Driver Card** | On Speak, the app says it aloud in the driver's language and shows a full-screen card in the driver's script |
| **Conversation** | Start with **Introduce yourself to the driver** (a polite card in their language). Chat bubbles labelled *You* / *Driver*, each with the translation in large text and the original in small text; tap your own bubble to show it full-screen to the driver. Continuous listening, where a **1.2 s pause ends a sentence**, **Who is speaking is decided by voice**: the phone's owner is always *You*, any other voice is the *Driver* (see below). A **You \| Driver** switch corrects it. A Voice/Text toggle sits at the top and works mid-ride. **Voice** speaks everything; **Text** speaks nothing automatically, with a ▶ on every bubble (an option in Settings also speaks your words to the driver) |
| **Reply suggestions** | After the driver speaks, 2–3 tap-to-reply buttons appear under their message, in your language (e.g. *Yes, okay* · *No, up to the mall gate* · *How long will it take?*). The AI suggests them in the same request as the translation, using the ride so far; tapping one speaks it to the driver at once. A reply whose numbers would change in translation is dropped. Offline or without a key, phrasebook replies are offered based on what the driver said (a fare → *That's too much*, a question → *Yes* / *No*) |
| **Quick phrases** | Stop here · Go slowly · How much? · Wait 5 minutes · Why this way? Each one speaks in the driver's language and works offline |
| **Navigation** | A mocked shared route announces each turn to the driver in their language **100 m ahead** |
| **Safety** | Say the safe word (checked whoever's turn it is) or **hold the shield for 2 s**. The app silently shares a location link and **refreshes it every 30 s** until the ride ends. It never translates the safe word to the driver. Only a small green dot appears, plus a short vibration, and a quiet spoken confirmation **only when earphones seem connected** (never on the speaker). Tap the dot to **send the location yourself by SMS or WhatsApp** to your trusted contact, or choose **I'm safe, cancel the alert**. A red dot means it failed: tap to retry |
| **Ending** | **End ride**, or say/tap *Stop here*. Ending by mistake? **Undo** reopens the ride |
| **After the ride** | Shows 2–3 local phrases you used, so you slowly need the app less |
| **Privacy** | Delete one ride or the whole history (History, or Settings → Privacy) |

### When things go wrong

| Situation | Behaviour |
|---|---|
| Traffic, horns, rain | The microphone stream is noise-suppressed (and passed to speech recognition where the browser accepts it: Chrome desktop, Edge). "Sentences" with no actual speech in them (engine hum, rain, road noise) are dropped. Low-confidence speech is **never guessed**. You see "Couldn't hear clearly" with an **Ask to repeat** button that says *"Please say that again"* in the driver's language |
| Accents | No accent setting, and the app never asks anyone to change how they speak |
| Code-mixed speech | Treated as the speaker's main language. English place names and numbers are kept as spoken |
| Wrong language detected | Tap any bubble and choose **Re-translate as…** |
| Who is speaking | **By voice.** After the one-time voice setup, each sentence is compared with the owner's voiceprint (pitch and voice shape, computed on the phone, no network). The driver's voice is learned during the first exchange. A clear match overrules the turn order; if the other person was recognised in the wrong language, the app asks them to repeat instead of translating it. Close calls (two similar voices) are left to the turn order and the **You \| Driver** switch. Without voice setup, the speaker alternates after each sentence |
| Money | Any amount the driver says appears in large digits with **"Driver said ₹250. Correct?"**. Answering No asks again. Amounts the passenger says also show in large digits, so the driver can read the offer |
| A number changed in translation | Confidence drops and the bubble gets an **amber border** with a warning |
| Overlapping speech | When one transcript holds both people's scripts (e.g. Devanagari and Kannada in the same sentence), the app keeps only the clearer voice's words, translates those, marks the bubble **overlapping speech** and offers **Ask to repeat**. English mixed with one Indian script is normal code-mixing and is not flagged. Browser speech recognition usually transcribes one voice, so this shows most with server speech-to-text |
| No internet | The app is installable and its screens load offline. Home shows the quick phrases (cached in advance) as full-screen cards for the driver. The last Driver Card is kept on the device |
| No internet, translators downloaded | **Settings → Offline translation** downloads AI4Bharat's IndicTrans2 models to the phone (int8): one pack for **between Indian languages** (320M), one for **English ↔ Indian languages** (two 200M models). When the server can't be reached, the destination and the ride conversation are translated on the phone by ONNX Runtime (WebAssembly), between English and the 22 scheduled languages. Bubbles say **Offline**; the number check still applies. See [tools/offline-mt](tools/offline-mt/README.md) |
| No voice for a language on the device | The app warns you and you show the screen instead |

---

## Architecture

```
┌──────────── browser (React + TS) ────────────┐        ┌──────── FastAPI (Python) ────────┐
│ Web Speech API  ─ 1.2 s pause → sentence      │  /api  │ rides service                    │
│ speechSynthesis ─ per-language voices          │ ─────► │  ├ safe word → silent SOS        │
│ geolocation     ─ city → driver language, SOS  │ nginx  │  ├ speaker by script             │
│ localStorage    ─ profile, phrase cache        │        │  ├ unclear → never guess         │
└───────────────────────────────────────────────┘        │  └ amounts → confirm             │
                                                          │ translation service              │
                                                          │  1. offline phrasebook (exact)   │
                                                          │  2. Claude (structured JSON)     │
                                                          │  3. "key not set"                │
                                                          │  + guards: numbers / landmarks   │
                                                          │ SQLite (rides, messages, SOS)    │
                                                          └──────────────────────────────────┘
```

```
backend/app/
  core/            config (env, safe defaults), logging, error mapping
  data/            languages & cities, phrasebook (23 languages), mock route
  services/
    translation/   provider chain: offline phrasebook → Claude, plus safety guards
    text_analysis  script detection, Hinglish, amounts, safe word, stop requests
    rides          conversation logic        sos  locale  profiles  stt
  api/routes/      meta, translate, profile, rides, safety, track, navigation
  db/              SQLAlchemy models + session
backend/tests/     pytest: API flows, analysis, translation guards (no keys needed)

frontend/src/
  hooks/           useSpeechRecognition, useSpeechSynthesis, useRideConversation,
                   useAudioRecorder, useGeolocation, useLongPress
  components/      ChatBubble, DriverCard, QuickPhrases, SafetyShield, NavPanel, …
  pages/           Onboarding, Home, Ride, Settings, Summary, History, SosLog
  offline/         on-device IndicTrans2 (English and 22 languages): text processing,
                   SentencePiece, ONNX Runtime decoding in a Web Worker, model download
                   (fallback with no internet)

tools/offline-mt/  exports the int8 models and the test data (see its README)
```

Languages: English and all 22 languages of India's Eighth Schedule: **Hindi, Bengali, Telugu, Marathi, Tamil, Urdu,
Gujarati, Kannada, Malayalam, Odia, Punjabi, Assamese, Maithili, Santali, Kashmiri, Nepali, Sindhi, Konkani, Dogri,
Manipuri (Meetei Mayek), Bodo, Sanskrit**. Urdu, Sindhi and Kashmiri screens read right to left. Where languages share a
script (Devanagari, Bengali, Perso-Arabic), the app tells them apart by marker words and letters and by which languages
the ride was set up with. Kashmiri, Dogri, Bodo, Manipuri and Santali are marked **Beta**; Bodo, Manipuri and Santali
screens are still in English.

**Regional languages** (Beta, translated by the AI only, so they need internet): Bhojpuri, Rajasthani, Haryanvi,
Chhattisgarhi, Magahi, Awadhi, Bundeli, Garhwali, Kumaoni, Tulu, Kodava, Khasi, Garo, Mizo, Kokborok, Bhili, Gondi, Ho,
Mundari, Kurukh. Screens, offline phrases and speech recognition use the closest official language (Kumaoni → Hindi,
Tulu → Kannada, Khasi → English). For any other language, choose **Other** and type its name.

### API

Interactive docs: http://localhost:3000/api/docs

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/status` | Which providers are configured, plus "key not set" notices |
| GET | `/api/locale?lat&lng` | Nearest city → driver language |
| GET | `/api/phrases?passenger&driver` | Quick phrases |
| POST | `/api/translate` | Stateless translation (`context`: destination / conversation) |
| POST | `/api/stt` | Optional server speech-to-text |
| GET/PUT | `/api/profile` | Language, output mode, your name and phone, up to 3 trusted contacts, safe word |
| POST | `/api/rides` · GET `/api/rides/{id}` | Ride sessions |
| DELETE | `/api/rides/{id}` · `/api/rides` | Delete one ride · all rides for this device |
| POST | `/api/rides/{id}/messages` | One finished sentence or quick phrase |
| POST | `/api/rides/{id}/messages/{mid}/retranslate` · `/amount` | Fix language · confirm fare |
| POST | `/api/rides/{id}/end` · `/resume` · GET `/summary` | End ride · undo the end · learned phrases |
| POST/GET | `/api/sos` | Raise an alert (`safe_word`, `long_press`, `test`) · SOS log |
| POST | `/api/sos/{id}/location` · `/cancel` | Refresh the shared location · "I'm safe" |
| GET | `/api/track/{token}` | Live location for trusted contacts (public; the link is the secret) |

Requests carry an anonymous `X-Device-Id` generated on the phone. No login is needed, and rides are visible only to
the device that created them.

---

## Local development

```bash
# backend
cd backend
python -m venv .venv && .venv/Scripts/activate      # or: source .venv/bin/activate
pip install -r requirements.txt pytest
pytest
uvicorn app.main:app --reload --port 8000

# frontend (proxies /api to :8000)
cd frontend
npm install
npm run dev      # http://localhost:5173
npm test         # offline translator: text processing, tokenizer, decoding
```

## Hosting the live demo (optional)

`docker compose` is the main way to run the app. For free single-container hosts, [`deploy/render.Dockerfile`](deploy/render.Dockerfile) builds one image where FastAPI also serves the built app (switched on by `STATIC_DIR`). On Render: **New → Blueprint → this repo**. It reads [`render.yaml`](render.yaml), creates a free Postgres database (so profiles, rides and alerts survive restarts; it expires after 30 days) and asks for `ANTHROPIC_API_KEY` and `GEMINI_API_KEY` (both optional). The free plan sleeps when idle, so the first visit takes about a minute: open the app a few minutes before a demo. The microphone needs HTTPS, which Render provides.

## Prototype limits (stated honestly)

- **SOS alerts go out only with Twilio keys.** With them, every trusted contact gets an SMS and WhatsApp
  message and contacts are called in priority order until one presses 1 (`services/sos_alerts.py`). Without them,
  everything is recorded in the SOS log only. Messages link to a live map (`/track/<token>`) when the app is
  hosted, or a map pin when run locally. See [LIMITATIONS.md](LIMITATIONS.md).
- **The passenger's phone number is not verified.** Phone verification (OTP) is a paid Twilio service, so it is
  not implemented yet. Details, Twilio trial limits and setup: [LIMITATIONS.md](LIMITATIONS.md).
- **Navigation uses a mocked shared route.** Reading a route from the passenger's maps app comes in the full build.
- **Browser speech recognition** listens in one language at a time. Voice ID tells who spoke, but a sentence
  heard in the wrong language has to be repeated (it is never guessed). With `STT_API_KEY` set, the server detects
  the language automatically.
- **Voice ID is a lightweight on-phone heuristic**, not biometric security. It separates clearly different voices
  well and holds back on similar ones. On Android, Chrome can't hand its microphone to speech recognition; if the
  phone can't run both at once, voice ID switches itself off for that ride and says so.
- The browser can't report the audio route. Earphones are detected from device names (after microphone
  permission), erring towards "not connected".
- **Phone calls can't be translated.** Android and iOS don't let other apps hear a call (including masked Ola/Uber
  calls), and on most phones the call also takes the microphone, so RideSaathi can't listen even on speakerphone.
  For pickup, ask the driver to use the ride app's text chat instead; Uber's chat can translate text.

## Hackathon checklist

- [x] Public GitHub repo with `docker-compose.yml`. `docker compose up --build` starts everything
- [x] App served on **port 3000** (`3000:80`). It shows the app, not a default server page
- [x] Starts and shows its main screen **with no secret keys**. Features that need a key say "key not set"
- [x] `.env.example` with placeholders, and the app starts without a `.env` file
- [x] Original code written during the hackathon (backend + frontend, well over 300 lines)
