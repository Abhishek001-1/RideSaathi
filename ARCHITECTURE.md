# RideSaathi: Architecture and Model Flow

This document shows which model or tool does each job in RideSaathi, where it runs (on the phone, on our
server or in a cloud API) and what happens when it isn't available. Section 9 sets out a plan for running the
whole app offline.

---

## 1. The big picture

```mermaid
flowchart LR
    subgraph Phone["📱 Phone (browser / PWA)"]
        UI["React UI<br/>(Vite + TypeScript)"]
        MIC["Microphone<br/>noise suppression"]
        VP["Voiceprint<br/>(MFCC + pitch)"]
        BSTT["Browser speech recognition<br/>(Web Speech API)"]
        BTTS["Phone voices<br/>(speechSynthesis)"]
        GPS["GPS"]
        LS["Local storage<br/>+ service worker cache"]
    end

    subgraph Server["🖥️ Backend (FastAPI, Python)"]
        API["/api routes"]
        TR["Translation service<br/>phrasebook → Claude → Gemini"]
        STT["Server STT<br/>Gemini / Whisper"]
        TTS["edge-tts voices"]
        SOS["SOS dispatcher"]
        DB[("SQLite")]
    end

    subgraph Cloud["☁️ External services"]
        CLAUDE["Anthropic Claude<br/>claude-opus-5-5"]
        GEM["Google Gemini<br/>flash-lite"]
        WHISPER["Whisper-compatible STT<br/>(OpenAI whisper-1)"]
        EDGE["Microsoft Edge TTS"]
        TWILIO["Twilio<br/>SMS · WhatsApp · Calls"]
        OSM["OpenStreetMap tiles"]
        GSTT["Google speech servers<br/>(behind Chrome's Web Speech)"]
    end

    MIC --> VP
    MIC --> BSTT --> GSTT
    UI <--> API
    API --> TR --> CLAUDE
    TR --> GEM
    API --> STT --> GEM
    STT --> WHISPER
    API --> TTS --> EDGE
    API --> SOS --> TWILIO
    API --> DB
    UI --> BTTS
    GPS --> UI
    UI --> LS
    UI -. tracking page .-> OSM
```

**In short:** the phone listens, works out who is speaking and plays speech. The server translates, stores
rides and sends SOS alerts. The cloud APIs supply the AI models and messaging.

---

## 2. One spoken sentence, end to end

```mermaid
sequenceDiagram
    participant P as Passenger / Driver
    participant Ph as Phone (browser)
    participant S as Backend
    participant AI as Claude / Gemini

    P->>Ph: Speaks a sentence
    Ph->>Ph: Noise-suppressed mic stream
    Ph->>Ph: Speech to text (browser, or server for regional languages)
    Ph->>Ph: 1.2 s pause = sentence finished
    Ph->>Ph: Voiceprint decides: You or Driver
    Ph->>Ph: Safe-word check (never sent for translation)
    Ph->>S: POST /api/rides/{id}/messages
    S->>S: 1. Offline phrasebook (exact match / destination pattern)
    alt Not in phrasebook
        S->>AI: 2. Claude (or 3. Gemini if no Claude key)
        AI-->>S: JSON: translation, confidence, landmarks, amounts, suggested replies
    end
    S->>S: Guards: numbers unchanged? landmarks kept? script cleaned
    S-->>Ph: Translation + confidence + reply suggestions
    Ph->>Ph: Show chat bubble (amber border if low confidence)
    Ph->>P: Speak translation (phone voice, or edge-tts if phone has none)
```

---

## 3. Which model or tool is used where

### 3.1 Listening (speech → text)

| Step | Tool / model | Runs | Online? | When it is used | Code |
|---|---|---|---|---|---|
| Mic capture | `getUserMedia` with `noiseSuppression`, `echoCancellation`, `autoGainControl` | Phone | No | Always | [useVoiceMonitor.ts](frontend/src/hooks/useVoiceMonitor.ts), [useAudioRecorder.ts](frontend/src/hooks/useAudioRecorder.ts) |
| Speech/noise gate | Own DSP: pitch + speech-band energy (300–3400 Hz) + loudness above background | Phone | No | Drops horns, engine hum and rain before they become "sentences" | [voiceprint.ts](frontend/src/audio/voiceprint.ts) |
| **Main STT** | **Web Speech API** (`SpeechRecognition`) | Phone → **Google servers** (Chrome) | **Yes** | The 23 official languages, in Chrome/Edge | [useSpeechRecognition.ts](frontend/src/hooks/useSpeechRecognition.ts) |
| Sentence end | 1.2 s silence timer | Phone | No | Always | `useSpeechRecognition.ts` (`silenceMs = 1200`) |
| **Regional STT** | **Google Gemini** (audio in, text out in the regional language) | Server → Google | **Yes** | Chhattisgarhi, Bhojpuri, Kumaoni and other regional languages no browser recognises (needs `GEMINI_API_KEY`) | [stt.py](backend/app/services/stt.py), [useClipListener.ts](frontend/src/hooks/useClipListener.ts) |
| **Fallback STT** | **Whisper-compatible API** (default OpenAI `whisper-1`) | Server → OpenAI | **Yes** | Browsers without built-in recognition (needs `STT_API_KEY`); also auto-detects the language | [stt.py](backend/app/services/stt.py) |
| **Offline STT** | **IndicConformer 600M** (AI4Bharat, MIT), int8, CTC, onnxruntime-web in a worker | Phone | No | Server unreachable and the model downloaded (Settings → Offline speech): 22 languages; regional ones use their fallback; no English | [offline/stt/](frontend/src/offline/stt), [tools/offline-stt](tools/offline-stt) |

For regional languages, the phone cuts each sentence by loudness (1 s pause ends it) into a 16 kHz mono WAV and
sends it to `POST /api/stt`. Whisper gets the closest official language as a hint (Kumaoni → Hindi). Gemini
gets a prompt asking it to write down exactly what was said in the regional language, without converting it
to Hindi.

### 3.2 Who is speaking (speaker identification)

| Tool | Runs | Online? | How it works | Code |
|---|---|---|---|---|
| **On-device voiceprint** (no ML model) | Phone | No | ~8 s enrolment. Each ~43 ms frame gives 12 MFCCs + pitch, and a sentence is summarised by their average. The owner's voice is always **You**; any other voice is the **Driver**. A **You \| Driver** switch corrects mistakes | [voiceprint.ts](frontend/src/audio/voiceprint.ts), [VoiceEnroll.tsx](frontend/src/components/VoiceEnroll.tsx) |

### 3.3 Translation

Order of providers in [translation/service.py](backend/app/services/translation/service.py):

```
Official target language:  Phrasebook → Claude → Gemini → "Translation key not set"
Regional target language:  Claude → Gemini → Phrasebook (closest official language) → "key not set"
Chhattisgarhi (either side): Google Cloud Translation → Claude → Gemini → Phrasebook (Hindi)
```

| # | Provider | Model | Runs | Online? | What it handles | Code |
|---|---|---|---|---|---|---|
| 1 | **Offline phrasebook** | Rules + regex, no model | Server | No | Quick phrases, destination sentences ("Mujhe Forum Mall ke paas jaana hai" → "Please go near Forum Mall"), navigation turns | [offline_provider.py](backend/app/services/translation/offline_provider.py), [phrasebook.py](backend/app/data/phrasebook.py) |
| 2 | **Anthropic Claude** | `claude-opus-5-5`, effort `low`, structured JSON output, cached system prompt | Server → Anthropic | **Yes** | Free-form, code-mixed speech; reply suggestions in the same request | [anthropic_provider.py](backend/app/services/translation/anthropic_provider.py) |
| 2a | **Google Cloud Translation** | Basic v2 API, `hne` | Server → Google | **Yes** | **Chhattisgarhi** only (either side). Fixed confidence 0.8; no reply suggestions (phrasebook replies used). Landmarks wrapped in `translate="no"`; skipped automatically if Google rejects the language | [google_provider.py](backend/app/services/translation/google_provider.py) |
| 3 | **Google Gemini** | `gemini-flash-lite-latest`, falling back to `gemini-flash-latest` and `gemini-2.5-flash-lite` | Server → Google | **Yes** | Same as Claude, used when no Claude key is set (the free key on Render) | [gemini_provider.py](backend/app/services/translation/gemini_provider.py) |

**What the AI returns (JSON):** `translation`, `detected_language`, `confidence`, `unclear`, `landmarks`,
`amounts`, `suggested_replies[]`.

**Safety checks after every translation**, in code rather than the model
([text_analysis.py](backend/app/services/text_analysis.py)):

- **Numbers kept:** if a rupee amount or number changed, confidence is capped at 0.4 and the app shows "A number may have changed".
- **Landmarks kept:** Latin-script place names must survive in the translation or be listed by the model; otherwise confidence is capped at 0.55.
- **Script cleanup:** stray Devanagari in a non-Devanagari target is fixed.
- **Unclear speech:** low-confidence speech is never guessed. The app shows "Couldn't hear clearly" and an **Ask to repeat** button.

### 3.4 Reply suggestions

| Situation | Source | Code |
|---|---|---|
| Online, with a key | Claude or Gemini, in the **same request** as the translation, using the ride so far | `suggested_replies` in the providers |
| Offline or no key | Phrasebook rules based on what the driver said (a fare → *That's too much*, a question → *Yes* / *No*) | [replies.py](backend/app/services/replies.py) |
| Always | Suggestions whose numbers change in translation are dropped | [replies.py](backend/app/services/replies.py) |

### 3.5 Speaking (text → speech)

| Step | Tool / model | Runs | Online? | When it is used | Code |
|---|---|---|---|---|---|
| **Main TTS** | **`speechSynthesis`** (the phone's own voices) | Phone | Depends on the phone (Android voice packs can be offline) | Whenever the phone has a voice for the language | [useSpeechSynthesis.ts](frontend/src/hooks/useSpeechSynthesis.ts) |
| **Fallback TTS** | **edge-tts** (Microsoft neural voices, e.g. `kn-IN-SapnaNeural`, `hi-IN-MadhurNeural`), female/male | Server → Microsoft | **Yes** | The phone has no voice for the language (often Gujarati) | [voice.py](backend/app/services/voice.py), `POST /api/voice` |
| Setup guide voice | edge-tts with pitch raised (mascot voice) | Server → Microsoft | **Yes** | Onboarding guide only | [guideVoice.ts](frontend/src/audio/guideVoice.ts) |
| Intro clip | Pre-recorded `intro-hi.mp3` | Phone | No | First launch | [frontend/public](frontend/public) |

### 3.6 Safety (SOS)

| Step | Tool | Runs | Online? | Code |
|---|---|---|---|---|
| Safe-word detection | Strict match on the STT transcript (2+ words, in order, final transcripts only) | Phone | No (but needs STT) | [Ride.tsx](frontend/src/pages/Ride.tsx) |
| Hold shield 2 s | Long-press | Phone | No | [SafetyShield.tsx](frontend/src/components/SafetyShield.tsx) |
| Location | Browser Geolocation API, refreshed every 30 s during an alert | Phone | No (GPS) | [useGeolocation.ts](frontend/src/hooks/useGeolocation.ts) |
| Alert SMS + WhatsApp | **Twilio REST API** | Server → Twilio | **Yes** | [messaging.py](backend/app/services/messaging.py), [sos_alerts.py](backend/app/services/sos_alerts.py) |
| Alert phone calls | **Twilio Voice** (TwiML, "press 1 to confirm", retry, then next contact) | Server → Twilio | **Yes** | [sos_alerts.py](backend/app/services/sos_alerts.py) |
| Manual share | `sms:` link and `wa.me` link with a Google Maps pin | Phone | Needs a network to send | [Ride.tsx](frontend/src/pages/Ride.tsx) |
| Live tracking page | Leaflet + **OpenStreetMap tiles** at `/track/<token>` | Contact's phone | **Yes** | [Track.tsx](frontend/src/pages/Track.tsx), [track.py](backend/app/api/routes/track.py) |

Without Twilio keys, messages and calls are **only logged** (simulated). See [LIMITATIONS.md](LIMITATIONS.md).

### 3.7 Other features

| Feature | Tool | Online? | Code |
|---|---|---|---|
| Driver language from GPS | Haversine distance to the nearest city in a built-in list | No | [locale.py](backend/app/services/locale.py) |
| Navigation turns | **Mocked** route, turns announced 100 m ahead through the phrasebook | No | [mock_route.py](backend/app/data/mock_route.py), [NavPanel.tsx](frontend/src/components/NavPanel.tsx) |
| After-ride phrases you learned | Rules over ride history | No | [learning.py](backend/app/services/learning.py) |
| Screen stays on | Wake Lock API | No | [useWakeLock.ts](frontend/src/hooks/useWakeLock.ts) |

---

## 4. Languages

Defined in [languages.py](backend/app/data/languages.py).

| Tier | Languages | Speech to text | Translation | Voice |
|---|---|---|---|---|
| **Official (23)** | Hindi, English, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi, Odia, Urdu, Assamese, Nepali, Konkani, Maithili, Sanskrit, Sindhi, Kashmiri, Dogri, Bodo, Manipuri, Santali | Browser (Web Speech) | Phrasebook + Claude/Gemini | Phone voice → edge-tts |
| **Regional, beta (20)** | Bhojpuri, Rajasthani, Haryanvi, **Chhattisgarhi**, Magahi, Awadhi, Bundeli, Garhwali, **Kumaoni**, Tulu, Kodava, Khasi, Garo, Mizo, Kokborok, Bhili, Gondi, Ho, Mundari, Kurukh | **Gemini audio** on the server | Claude/Gemini only (phrasebook falls back to the closest official language) | Closest official language's voice |
| **Not listed** | Any other | Browser (English locale) | Claude/Gemini | English voice |

Each regional language has a `fallback` official language (e.g. Kumaoni → Hindi, Tulu → Kannada).

---

## 5. Data and storage

| What | Where | Code |
|---|---|---|
| Rides, messages, profiles, trusted contacts, SOS events, delivery log | **SQLite** on the server (SQLAlchemy) | [db/models.py](backend/app/db/models.py) |
| Voiceprint | **Phone only**, never uploaded | [voiceprint.ts](frontend/src/audio/voiceprint.ts) |
| Settings, cached quick phrases, last Driver Card | Browser `localStorage` | [storage.ts](frontend/src/utils/storage.ts) |
| App shell (HTML, JS, CSS, icons, fonts) | Service worker cache. `/api` is **never** cached | [sw.js](frontend/public/sw.js) |

Users can delete one ride or the whole history (History, or Settings → Privacy).

---

## 6. API surface (backend)

| Route | Purpose |
|---|---|
| `GET /api/health`, `/status`, `/languages`, `/locale`, `/phrases` | Health, which features are on, language list, GPS → city, quick phrases |
| `POST /api/translate` | One-off translation (destination screen) |
| `POST /api/stt` | Server speech-to-text (Gemini / Whisper) |
| `POST /api/voice` | edge-tts audio clip |
| `/api/rides/...` | Create, list, delete rides; send messages; retranslate; end, resume, summary |
| `/api/profile` | Passenger profile + trusted contacts |
| `/api/sos/...` | Raise alert, update location, cancel ("I'm safe"), Twilio key-press callback |
| `GET /api/track/{token}` | Live location for the tracking page |
| `GET /api/navigation/route` | Mocked route |

Route files: [backend/app/api/routes/](backend/app/api/routes).

---

## 7. Deployment

| Mode | How | Config |
|---|---|---|
| Local | `docker compose up --build` → http://localhost:3000 (nginx frontend + FastAPI backend) | [docker-compose.yml](docker-compose.yml) |
| Hosted (live demo) | **Render** free plan, single Docker image, `GEMINI_API_KEY` set | [render.yaml](render.yaml), [deploy/render.Dockerfile](deploy/render.Dockerfile) |

### Keys and what they switch on

| Variable | Switches on | Without it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude translation + replies | Gemini, else phrasebook only |
| `GEMINI_API_KEY` | Gemini translation + replies, regional-language STT | Phrasebook only; regional languages use the Hindi recogniser |
| `GOOGLE_TRANSLATE_API_KEY` | Google Cloud Translation for Chhattisgarhi | Claude / Gemini translate Chhattisgarhi |
| `STT_API_KEY` | Whisper STT for browsers without Web Speech | Browser STT only |
| `TWILIO_*` | Real SMS, WhatsApp and calls | Logged only |
| `PUBLIC_BASE_URL` | Live map link and "press 1" in alerts | Map pin; an answered call counts as confirmed |

---

## 8. What works without internet today

| Feature | Offline? | Why |
|---|---|---|
| App opens | ✅ | Service worker caches the shell |
| Quick phrases, last Driver Card | ✅ | Cached in `localStorage` |
| Voiceprint (You / Driver) | ✅ | On-device |
| GPS | ✅ | On-device |
| Speech to text | ✅ / ❌ | With the offline model downloaded: on-device IndicConformer (22 languages, not English). Otherwise ❌: Web Speech uses Google servers, server STT uses Gemini/Whisper |
| Free-form translation | ❌ | Claude/Gemini APIs; even the phrasebook runs on the **server** |
| Ride history / new messages | ❌ | Stored on the server |
| Speaking translations | ⚠️ | Only if the phone has an offline voice for the language |
| SOS SMS / WhatsApp / calls | ❌ | Twilio needs internet |
| Tracking map | ❌ | Server + OpenStreetMap tiles |

---

## 9. Plan: running fully offline

The idea is to make the app **offline-first, not offline-only**. With internet, the current cloud models keep
running (best quality). Without it, the app switches to models that run on the phone. This needs a **native
Android wrapper** (e.g. Capacitor around the existing React UI) for silent SMS, background location and fast
on-device models.

### 9.1 Proposed offline model at each step

```mermaid
flowchart LR
    MIC["Mic"] --> STT["On-device STT<br/>IndicConformer / SraVaani"]
    STT --> VP["Voiceprint<br/>(already offline)"]
    VP --> MT["On-device translation<br/>IndicTrans2 / Sarvam-Translate"]
    MT --> G["Guards: numbers,<br/>landmarks (port to TS)"]
    G --> TTS["Phone voices /<br/>Indic Parler-TTS"]
    MT -.optional.-> SLM["Small LM for replies<br/>Sarvam-1 / Navarasa 2B"]
    SOS["Safe word"] --> SMS["Native SMS via SIM<br/>(no data needed)"]
```

| Step | Today (online) | Offline replacement | Size (approx.) |
|---|---|---|---|
| Speech → text (official) | Web Speech API (Google) | **IndicConformer** (AI4Bharat, 22 languages) or **IndicWhisper**; or Chrome's on-device recognition where supported | ~100–250 MB |
| Speech → text (regional) | Gemini audio | **SraVaani-1.0** (IISc + ARTPARK, MIT, 63–65 languages and dialects incl. Chhattisgarhi, Kumaoni, Garhwali, Bhojpuri) | — |
| Translation | Claude / Gemini | **IndicTrans2 distilled** (all 22 scheduled languages, direct Indic↔Indic); **Sarvam-Translate 4B** on better phones | ~200M params / 4B |
| Reply suggestions | Claude / Gemini | Phrasebook rules (existing) or a small LM: **Sarvam-1 (2B)**, **Navarasa 2.0 (2B)** | ~1–1.5 GB |
| Text → speech | Phone voices / edge-tts | Phone voices (Android offline packs); **Indic Parler-TTS** for missing languages | varies |
| Phrasebook, guards, replies | Python on the server | Port to TypeScript, run on the phone | small |
| Ride storage | SQLite on the server | IndexedDB / SQLite on the phone | — |
| SOS | Twilio | Native `SmsManager` (works with mobile signal, no data); Twilio when online | — |
| Fonts | Google Fonts | Bundled with the app | small |

### 9.2 Chhattisgarhi and Kumaoni offline

| Need | Chhattisgarhi | Kumaoni |
|---|---|---|
| Speech → text | ✅ SraVaani-1.0 (MIT) | ✅ SraVaani-1.0, ~30% word error rate |
| Translation | ✅ NLLB-200 (`hne_Deva`), **non-commercial license** | ⚠️ Community NLLB fine-tune (Hindi→Kumaoni), **non-commercial license** |
| Text → speech | ⚠️ Community VITS model (MIT), unverified quality | ❌ None found |
| Small LM | ❌ | ❌ |

**Practical approach:** understand these speakers with SraVaani and reply in **Hindi** (their fallback
language), which most of them understand. Fine-tune IndicTrans2 on Chhattisgarhi/Kumaoni ride phrases later.

### 9.3 Suggested order of work

1. Move the phrasebook, guards and reply rules to the frontend; store rides on the phone. *(Phrasebook mode then works fully offline.)*
2. Use the phone's own voices offline; bundle fonts.
3. Add on-device speech recognition (IndicConformer / SraVaani).
4. Add on-device translation (IndicTrans2) and switch providers automatically by connectivity.
5. Wrap in Capacitor; add native SIM-based SMS for SOS.
6. Optional: a small LM for reply suggestions on high-end phones.

### 9.4 Trade-offs to keep in mind

- **Quality:** on-device models are weaker than Claude on code-mixed speech, so the number and landmark guards matter more.
- **Phone limits:** budget phones (3–4 GB RAM) handle IndicTrans2 but struggle with 2–4B models; expect a one-time download of 0.5–2 GB.
- **Licenses:** check each model's license before shipping (NLLB-200 and some community fine-tunes are non-commercial).
- **Model lists change quickly:** recheck the versions and supported languages before building on them.
