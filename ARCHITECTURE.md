# RideSaathi: Architecture and Model Flow

This document shows which model or tool does each job in RideSaathi, where it runs (on the phone, on our
server or in a cloud API) and what happens when it isn't available. RideSaathi is **offline-first**: with a
connection it uses the cloud models; without one it switches to models that run on the phone (section 4).
Section 11 lists what is still left for a fully offline app.

---

## 1. The big picture

```mermaid
flowchart LR
    subgraph Phone["📱 Phone (browser / PWA)"]
        UI["React UI<br/>(Vite + TypeScript)"]
        MIC["Microphone<br/>noise suppression"]
        GATE["Speech / noise gate<br/>(pitch + speech band)"]
        BSTT["Browser speech recognition<br/>(Web Speech API)"]
        OSTT["On-device STT worker<br/>IndicConformer + Parakeet (ONNX)"]
        OMT["On-device translation worker<br/>IndicTrans2 (ONNX)"]
        BTTS["Phone voices<br/>(speechSynthesis)"]
        GPS["GPS"]
        LS["localStorage: settings, phrases,<br/>local rides"]
        CS["Cache Storage: app shell,<br/>models, ONNX runtime"]
    end

    subgraph Server["🖥️ Backend (FastAPI, Python)"]
        API["/api routes<br/>+ rate limiter"]
        TR["Translation service<br/>phrasebook → Claude → Grok → Gemini → Groq"]
        STT["Server STT<br/>Gemini / Whisper"]
        TTS["edge-tts voices"]
        SOS["SOS dispatcher"]
        DB[("SQLite (local)<br/>Postgres (Render)")]
    end

    subgraph Cloud["☁️ External services"]
        CLAUDE["Anthropic Claude<br/>claude-opus-5-5"]
        GROK["xAI Grok / Groq<br/>(OpenAI-compatible)"]
        GEM["Google Gemini<br/>flash-lite"]
        WHISPER["Whisper-compatible STT<br/>(Groq whisper-large-v3 /<br/>OpenAI whisper-1)"]
        EDGE["Microsoft Edge TTS"]
        TWILIO["Twilio<br/>SMS · WhatsApp · Calls"]
        OSM["OpenStreetMap tiles"]
        GSTT["Google speech servers<br/>(behind Chrome's Web Speech)"]
        HF["Hugging Face<br/>(offline model files)"]
    end

    MIC --> GATE
    MIC --> BSTT --> GSTT
    MIC --> OSTT
    UI <--> API
    UI --> OMT
    API --> TR --> CLAUDE
    TR --> GROK
    TR --> GEM
    API --> STT --> GEM
    STT --> WHISPER
    API --> TTS --> EDGE
    API --> SOS --> TWILIO
    TWILIO -. press-1 callback .-> API
    API --> DB
    UI --> BTTS
    GPS --> UI
    UI --> LS
    HF -. one-time download .-> CS
    CS --> OSTT
    CS --> OMT
    UI -. tracking page .-> OSM
```

**In short:** the phone listens, filters out road noise and plays speech. Online, the server translates,
stores rides and sends SOS alerts, and the cloud APIs supply the AI models and messaging. Offline, the phone
writes down speech and translates on its own with downloaded models, and keeps the ride on the phone.

---

## 2. One spoken sentence, end to end

```mermaid
sequenceDiagram
    participant P as Passenger / Driver
    participant Ph as Phone (browser)
    participant S as Backend
    participant AI as Claude / Grok / Gemini / Groq

    P->>Ph: Speaks a sentence
    Ph->>Ph: Noise-suppressed mic stream; speech/noise gate drops horns and engine hum
    Ph->>Ph: Whose turn is it? (passenger ↔ driver, switch corrects it)
    alt Server reachable
        Ph->>Ph: Speech to text (browser, or WAV clip → server for regional languages)
    else Offline
        Ph->>Ph: WAV clip → on-device IndicConformer / Parakeet
    end
    Ph->>Ph: Safe-word check (raises SOS, never translated)
    alt Server reachable
        Ph->>S: POST /api/rides/{id}/messages
        S->>S: Safe-word check again, then 1. offline phrasebook
        alt Not in phrasebook
            S->>AI: 2. Claude → Grok → Gemini → Groq (first one available)
            AI-->>S: JSON: translation, confidence, landmarks, amounts, suggested replies
        end
        S->>S: Guards: numbers unchanged? landmarks kept? script cleaned
        S->>S: "Stop here" from the passenger ends the ride
        S-->>Ph: Translation + confidence + reply suggestions
    else Offline (or a local-only ride)
        Ph->>Ph: On-device IndicTrans2 (direct, or via English) + number guard
    end
    Ph->>Ph: Show chat bubble (amber border if low confidence); turn passes to the other person
    Ph->>P: Speak translation (phone voice, or edge-tts if phone has none)
```

### 2.1 The same message as numbered steps

**Online, on the server** (`POST /api/rides/{id}/messages`):

| # | Step | Detail |
|---|---|---|
| 1 | Request arrives | Tagged with `X-Device-Id`; rate limit 120 per minute per device |
| 2 | Safe-word check | A match raises SOS; the sentence is **never translated** |
| 3 | Same language? | Passed through unchanged, confidence 1.0 |
| 4 | Phrasebook | Exact match (case, punctuation and spacing ignored): instant answer, no AI |
| 5 | AI chain | Claude → Grok → Gemini → Groq; each has a timeout, and a busy one hands over to the next |
| 6 | Guards | Numbers kept (else confidence 0.4), landmarks kept (else 0.55), script cleaned |
| 7 | "Stop here" | From the passenger, ends the ride (can be undone) |
| 8 | Reply suggestions | From the AI, or phrasebook rules; any whose numbers change are dropped |
| 9 | Saved and returned | Stored in the database; **confidence below 0.6 shows an amber border** |

**Offline, on the phone** (Web Workers with onnxruntime-web):

| # | Step | Detail |
|---|---|---|
| 1 | Connection lost | `navigator.onLine` plus a `/api/health` ping every 15 s; Wi-Fi with no internet counts as offline |
| 2 | Clip cut | Loudness listener ends the sentence at a 0.8 s pause, 16 kHz mono WAV |
| 3 | Speech to text | IndicConformer (22 languages) or Parakeet (English) in a worker |
| 4 | Safe-word check | On the phone; SOS opens a ready SMS with a map pin |
| 5 | Translation | IndicTrans2 in a worker, direct or via English |
| 6 | Number guard | Ported to TypeScript, caps confidence at 0.4 |
| 7 | Saved locally | Kept in `localStorage` as a local ride, **never sent to the server** |
| 8 | Spoken | Phone voice only; otherwise the text stays on screen |
| 9 | Mid-ride drop | A request that fails with a network error **falls back to the phone automatically** |

---

## 3. Which model or tool is used where

### 3.0 All models at a glance

16 models and engines. "Key point" is the one thing to remember about each.

| Job | Model / engine | By, licence, size | Runs | Needs internet | Key point |
|---|---|---|---|---|---|
| Listen | Web Speech API | Chrome / Edge (Google) | Phone → Google | Yes | Free and instant, but needs internet and a Chromium browser |
| Listen | Gemini audio | Google, `gemini-flash-lite-latest` | Server → Google | Yes | The only path that turns regional speech (Chhattisgarhi, Kumaoni…) into text |
| Listen | Whisper | Groq `whisper-large-v3` / OpenAI `whisper-1` | Server → Groq / OpenAI | Yes | The detected language decides who spoke |
| Listen | IndicConformer | AI4Bharat, MIT, 600M int8, ~600 MB in memory | Phone | No | Speech recognition with zero network, 22 languages |
| Listen | Parakeet TDT-CTC | NVIDIA, CC-BY-4.0, 110M int8, ~130 MB | Phone | No | Only shipped because every test clip is within 10% character error |
| Translate | Phrasebook | Hand-written, no model | Server | No | Exact match only, so it never mistranslates (confidence 1.0) |
| Translate | Claude | Anthropic, `claude-opus-5-5`, effort `low` | Server → Anthropic | Yes | Best on code-mixed speech like Hinglish |
| Translate | Grok | xAI, `grok-4-fast-non-reasoning` | Server → xAI | Yes | One setting (`GROK_API_KEY`) serves both Grok and Groq |
| Translate | Gemini | Google, flash-lite → flash → 3.5-flash-lite | Server → Google | Yes | Free tier, three models to fall back on |
| Translate | Groq | `openai/gpt-oss-120b`, reasoning `low` | Server → Groq | Yes | Last, because it gets Kannada numbers and places wrong more often |
| Translate | IndicTrans2 distilled | AI4Bharat, MIT, 320M + 200M + 200M int8 | Phone | No | Pipeline ported to TypeScript and checked against Python test vectors |
| Speak | Phone voices | `speechSynthesis` | Phone | Depends on the phone | Free, instant, offline with Android voice packs |
| Speak | edge-tts | Microsoft neural voices, 10 languages × female/male | Server → Microsoft | Yes | Fills gaps in phones' voice coverage (Gujarati, Odia, Malayalam) |
| Own code | Speech / noise gate | FFT, autocorrelation, MFCC in TypeScript | Phone | No | Horns, engine hum and rain never become a sentence |
| Own code | Safe-word matcher | Word order + recorded variants | Phone + server | No | Never translated, shown or spoken |
| Runtime | onnxruntime-web | Microsoft, ~15 MB | Phone | No (after download) | Every file SHA-256 checked; a cache with a manifest is always complete |

### 3.1 Listening (speech → text)

| Step | Tool / model | Runs | Online? | When it is used | Code |
|---|---|---|---|---|---|
| Mic capture | `getUserMedia` with `noiseSuppression`, `echoCancellation`, `autoGainControl` | Phone | No | Always | [useVoiceMonitor.ts](frontend/src/hooks/useVoiceMonitor.ts), [useAudioRecorder.ts](frontend/src/hooks/useAudioRecorder.ts) |
| Speech/noise gate | Own DSP on every frame: pitch 70–400 Hz (autocorrelation), at least 35% of energy in 300–3400 Hz, and 8 dB above a background level that keeps adapting (drops at once, rises slowly). Whispers: no pitch needed, 30% in band and 6 dB above background | Phone | No | Drops "sentences" heard in horns, engine hum and rain. Off on Android Chrome (it can't share the mic with recognition) and switched off automatically if it blocks recognition | [voiceprint.ts](frontend/src/audio/voiceprint.ts), [useVoiceMonitor.ts](frontend/src/hooks/useVoiceMonitor.ts) |
| Connectivity check | `navigator.onLine` **plus** a `GET /api/health` ping every 15 s | Phone | — | Decides online vs offline path (Wi-Fi without internet counts as offline) | [useConnectivity.ts](frontend/src/hooks/useConnectivity.ts) |
| **Main STT** | **Web Speech API** (`SpeechRecognition`) | Phone → **Google servers** (Chrome) | **Yes** | The 23 official languages, in Chrome/Edge, while online | [useSpeechRecognition.ts](frontend/src/hooks/useSpeechRecognition.ts) |
| Sentence end | 1.2 s silence timer (browser STT); 0.8 s pause in loudness (clip listener, `END_SILENCE_MS`) | Phone | No | Always | `useSpeechRecognition.ts`, [useClipListener.ts](frontend/src/hooks/useClipListener.ts) |
| **Regional STT** | **Google Gemini** (audio in, text out in the regional language), tries fallback models on 404/429/5xx | Server → Google | **Yes** | Chhattisgarhi, Bhojpuri, Kumaoni and other regional languages no browser recognises (needs `GEMINI_API_KEY`) | [stt.py](backend/app/services/stt.py), [useClipListener.ts](frontend/src/hooks/useClipListener.ts) |
| **Fallback STT** | **Whisper-compatible API**: default OpenAI `whisper-1`; the live demo uses Groq `whisper-large-v3` (`STT_API_URL`, `STT_MODEL`) | Server → OpenAI / Groq | **Yes** | Browsers without built-in recognition (tap to record; needs `STT_API_KEY`); also auto-detects the language. Regional languages go to Gemini first when its key is set | [stt.py](backend/app/services/stt.py) |
| **Offline STT (Indian)** | **IndicConformer 600M** (AI4Bharat, MIT), int8, CTC, onnxruntime-web in a worker | Phone | No | Server unreachable and the model downloaded (Settings → Offline speech): 22 languages; regional languages use their fallback | [offline/stt/](frontend/src/offline/stt), [useOfflineStt.ts](frontend/src/hooks/useOfflineStt.ts), [tools/offline-stt](tools/offline-stt) |
| **Offline STT (English)** | **NVIDIA Parakeet TDT-CTC 110M** (CC-BY-4.0), CTC branch, int8, same features + greedy CTC as IndicConformer | Phone | No | English while offline. Shipped in the same download; loaded into memory only when English is first needed (~130 MB) | [offline/stt/engine.ts](frontend/src/offline/stt/engine.ts), [add_english.py](tools/offline-stt/add_english.py) |

For regional languages online, and for every language offline, the phone cuts each sentence by loudness into
a 16 kHz mono WAV ("clip turn"). Online it goes to `POST /api/stt`; offline to the on-device worker. Whisper
gets the closest official language as a hint (Kumaoni → Hindi). Gemini gets a prompt asking it to write down
exactly what was said in the regional language, without converting it to Hindi.

### 3.2 Who is speaking

| Tool | Runs | Online? | How it works | Code |
|---|---|---|---|---|
| **Turn order** | Phone | No | The conversation alternates: the app listens in the passenger's language, then (after a clear message) in the driver's. A **You \| Driver** switch corrects it. Typed messages are always the passenger's | [Ride.tsx](frontend/src/pages/Ride.tsx) (`turn`, `setTurn(other(...))`) |
| Language detection (fallback recorder) | Server (Whisper) | Yes | The detected language decides the speaker: driver's language → Driver, else You | [Ride.tsx](frontend/src/pages/Ride.tsx) (`toggleRecorder`) |

The earlier voiceprint enrolment (MFCC profile of the owner's voice) has been **removed**. `voiceprint.ts`
still computes MFCC + pitch, but only to decide "is this speech?", not "whose speech?". The
`rs.voiceprint` storage key in [storage.ts](frontend/src/utils/storage.ts) is a leftover.

### 3.3 Translation (online, on the server)

Order of providers in [translation/service.py](backend/app/services/translation/service.py):

```
Official target language:  Phrasebook → Claude → Grok (xAI) → Gemini → Groq → "Translation key not set"
Regional target language:  Claude → Grok → Gemini → Groq → Phrasebook (closest official language) → "key not set"
Same language both sides:  passthrough (confidence 1.0)
```

A provider that is busy, over quota or unreachable returns nothing and the next one is tried. If Gemini
answers with an error notice and a Grok/Groq key is set, Grok/Groq is tried as well.

| # | Provider | Model | Runs | Online? | What it handles | Code |
|---|---|---|---|---|---|---|
| 1 | **Offline phrasebook** | Rules + regex, no model. 15 phrases in all 23 official languages, matched exactly (case, punctuation, spacing and digit style ignored; different wording goes to the AI). Destination patterns in 13 languages | Server | No | Quick phrases, replies, destination sentences ("Mujhe Forum Mall ke paas jaana hai" → "Please go near Forum Mall", confidence 0.75), navigation turns | [offline_provider.py](backend/app/services/translation/offline_provider.py), [phrasebook.py](backend/app/data/phrasebook.py) |
| 2 | **Anthropic Claude** | `claude-opus-5-5`, effort `low`, structured JSON output, cached system prompt | Server → Anthropic | **Yes** | Free-form, code-mixed speech; reply suggestions in the same request | [anthropic_provider.py](backend/app/services/translation/anthropic_provider.py) |
| 3 | **xAI Grok** | `grok-4-fast-non-reasoning` (key `xai-…`), JSON-schema output, same prompt as Claude | Server → xAI | **Yes** | Same as Claude, when there is no Claude key | [grok_provider.py](backend/app/services/translation/grok_provider.py) |
| 4 | **Google Gemini** | `gemini-flash-lite-latest`, falling back to `gemini-flash-latest` and `gemini-3.5-flash-lite` | Server → Google | **Yes** | Same as Claude (the free key on Render) | [gemini_provider.py](backend/app/services/translation/gemini_provider.py) |
| 5 | **Groq** | `openai/gpt-oss-120b` (key `gsk_…`), reasoning effort `low` | Server → Groq | **Yes** | Free backup only when Gemini is busy or out of quota: less accurate on Kannada and regional numbers/places | [grok_provider.py](backend/app/services/translation/grok_provider.py) |

Grok and Groq share one setting (`GROK_API_KEY`): the key prefix picks the URL and model; `GROK_API_URL` and
`GROK_MODEL` override them ([config.py](backend/app/core/config.py)).

**What the AI returns (JSON):** `translation`, `detected_language`, `confidence`, `unclear`, `landmarks`,
`amounts`, `suggested_replies[]`.

**Safety checks after every translation**, in code rather than the model
([text_analysis.py](backend/app/services/text_analysis.py)):

- **Numbers kept:** if a rupee amount or number changed, confidence is capped at 0.4 and the app shows "A number may have changed".
- **Landmarks kept:** for AI translations, Latin-script place names must survive in the translation or be listed by the model; otherwise confidence is capped at 0.55.
- **Script cleanup:** stray Devanagari in a non-Devanagari target is fixed.
- **Unclear speech:** low-confidence speech is never guessed. The app shows "Couldn't hear clearly" and an **Ask to repeat** button.

### 3.4 Translation (offline, on the phone)

Used when the server can't be reached, and always for a local-only ride (section 4.3). Code:
[frontend/src/offline/](frontend/src/offline).

| Piece | What it is | Code |
|---|---|---|
| Models | **IndicTrans2 distilled** (AI4Bharat, MIT), int8 ONNX: `indic-indic` 320M, `en-indic` 200M, `indic-en` 200M | [constants.ts](frontend/src/offline/constants.ts) |
| Download packs | Settings → Offline translation: **Indian languages** (`indic-indic`) and **English** (`en-indic` + `indic-en`) | [modelStore.ts](frontend/src/offline/modelStore.ts), [OfflineModelCard.tsx](frontend/src/components/OfflineModelCard.tsx) |
| Routing | App language → FLORES tag; regional languages use their official fallback (Bhojpuri → Hindi). Indian ↔ Indian with only the English pack goes **through English** (two models) | [languages.ts](frontend/src/offline/languages.ts) |
| Pipeline | IndicProcessor preprocess → SentencePiece tokenizer → greedy decoding (encoder/decoder with KV cache) → postprocess, all in TypeScript, ported from IndicTransToolkit and checked against Python test vectors | [translator.ts](frontend/src/offline/translator.ts), [indicProcessor.ts](frontend/src/offline/indicProcessor.ts), [sentencepiece.ts](frontend/src/offline/sentencepiece.ts), [moses.ts](frontend/src/offline/moses.ts), [engine.ts](frontend/src/offline/engine.ts) |
| Runs in | A module Web Worker; models freed after 5 min idle (kept while a ride is open) | [worker.ts](frontend/src/offline/worker.ts), [index.ts](frontend/src/offline/index.ts) |
| Confidence | 0.8 direct, 0.7 via English; number guard (ported to TS) caps it at 0.4. No landmark guard, no reply suggestions | [translator.ts](frontend/src/offline/translator.ts), [numbers.ts](frontend/src/offline/numbers.ts) |
| Errors | `OfflineModelMissing` tells the user which pack to download for this language pair | [client.ts](frontend/src/api/client.ts), [Ride.tsx](frontend/src/pages/Ride.tsx) |

### 3.5 Reply suggestions

| Situation | Source | Code |
|---|---|---|
| Online, with a key | Claude / Grok / Gemini / Groq, in the **same request** as the translation, using the ride so far | `suggested_replies` in the providers |
| Online, no key | Phrasebook rules based on what the driver said (a fare → *That's too much*, a question → *Yes* / *No*) | [replies.py](backend/app/services/replies.py) |
| Offline | None (quick phrases from the local cache are still available) | [useRideConversation.ts](frontend/src/hooks/useRideConversation.ts) |
| Always | Suggestions whose numbers change in translation are dropped | [replies.py](backend/app/services/replies.py) |

### 3.6 Speaking (text → speech)

| Step | Tool / model | Runs | Online? | When it is used | Code |
|---|---|---|---|---|---|
| Output mode | **Voice** speaks every translation. **Text** speaks nothing automatically (the driver reads the screen), unless "speak my words to the driver" is on; quick phrases, replies, turns and ▶ always speak | Phone | No | Switch on the Ride screen and in Settings | [OutputToggle.tsx](frontend/src/components/OutputToggle.tsx), [Ride.tsx](frontend/src/pages/Ride.tsx) (`speakOut`) |
| **Main TTS** | **`speechSynthesis`** (the phone's own voices) | Phone | Depends on the phone (Android voice packs can be offline) | Whenever the phone has a voice for the language | [useSpeechSynthesis.ts](frontend/src/hooks/useSpeechSynthesis.ts) |
| **Fallback TTS** | **edge-tts** (Microsoft neural voices, e.g. `kn-IN-SapnaNeural`, `hi-IN-MadhurNeural`), female/male in 10 languages (en, hi, kn, ta, te, bn, mr, gu, ml, ur), returned as MP3, recent clips cached in memory | Server → Microsoft | **Yes** | The phone has no voice for the language (often Gujarati, Odia, Malayalam) | [voice.py](backend/app/services/voice.py), `POST /api/voice` |
| Setup guide voice | edge-tts with pitch raised (mascot voice); `CLOUD_VOICE=false` uses the phone voice | Server → Microsoft | **Yes** | Onboarding guide only | [guideVoice.ts](frontend/src/audio/guideVoice.ts) |
| Earphone check | Quiet spoken confirmations only when earphones seem connected | Phone | No | Discreet feedback (e.g. SOS) | [audioRoute.ts](frontend/src/utils/audioRoute.ts) |
| Intro clip | Pre-recorded `intro-hi.mp3` | Phone | No | First launch | [frontend/public](frontend/public) |

The mic pauses while the app is speaking so it doesn't hear itself.

### 3.7 Safety (SOS)

| Step | Tool | Runs | Online? | Code |
|---|---|---|---|---|
| Safe-word detection | Strict match (2+ words, in order, plus saved variants) on every transcript or typed message, **whoever's turn it is**. Checked on the phone and again on the server; never translated, shown or spoken | Phone + server | No (but needs STT) | [Ride.tsx](frontend/src/pages/Ride.tsx), [sos.ts](frontend/src/utils/sos.ts), [rides.py](backend/app/services/rides.py) |
| Safe-word test | Practice screen in setup and Settings; the phone's own mis-hearings of the word are saved as variants | Phone | No | [SafeWordTest.tsx](frontend/src/components/SafeWordTest.tsx) |
| Test alert | "Send test alert" in setup checks that contacts receive messages | Server → Twilio | **Yes** | [Onboarding.tsx](frontend/src/pages/Onboarding.tsx) |
| Safe-word peek | Key button shows the safe word for a few seconds, hidden at once if the app goes to the background | Phone | No | [SafeWordPeek.tsx](frontend/src/components/SafeWordPeek.tsx) |
| Hold shield 2 s | Long-press | Phone | No | [SafetyShield.tsx](frontend/src/components/SafetyShield.tsx) |
| Location | Browser Geolocation API, refreshed every 30 s during an alert | Phone | No (GPS) | [useGeolocation.ts](frontend/src/hooks/useGeolocation.ts) |
| Alert SMS + WhatsApp | **Twilio REST API**; an open alert is reused rather than sent twice | Server → Twilio | **Yes** | [messaging.py](backend/app/services/messaging.py), [sos.py](backend/app/services/sos.py), [sos_alerts.py](backend/app/services/sos_alerts.py) |
| Alert phone calls | **Twilio Voice** (TwiML, "press 1 to confirm", retry, then next contact) | Server → Twilio | **Yes** | [sos_alerts.py](backend/app/services/sos_alerts.py) |
| Manual share | `sms:` link and `wa.me` link with a Google Maps pin | Phone | Needs a network to send | [Ride.tsx](frontend/src/pages/Ride.tsx) |
| "I'm safe" | Cancels the alert and tells contacts | Server | Yes | [sos.py](backend/app/services/sos.py) |
| Live tracking page | Leaflet + **OpenStreetMap tiles** at `/track/<token>`; link valid up to 12 h, and 1 h after the ride | Contact's phone | **Yes** | [Track.tsx](frontend/src/pages/Track.tsx), [track.py](backend/app/api/routes/track.py) |
| Alert history | SOS log screen | Phone ↔ server | Yes | [SosLog.tsx](frontend/src/pages/SosLog.tsx), [ActiveAlertBanner.tsx](frontend/src/components/ActiveAlertBanner.tsx) |

Without Twilio keys, messages and calls are **only logged** (simulated). See [LIMITATIONS.md](LIMITATIONS.md).

### 3.8 Other features

| Feature | Tool | Online? | Code |
|---|---|---|---|
| Driver language from GPS | Haversine distance to the nearest city in a built-in list | No (runs on server) | [locale.py](backend/app/services/locale.py) |
| Navigation turns | **Mocked** route, turns announced 100 m ahead through the phrasebook | No | [mock_route.py](backend/app/data/mock_route.py), [NavPanel.tsx](frontend/src/components/NavPanel.tsx) |
| "Stop here" | A passenger's spoken stop request ends the ride (can be undone) | Server | [text_analysis.py](backend/app/services/text_analysis.py) (`is_stop_request`), [rides.py](backend/app/services/rides.py) |
| Fare confirmation | Confirm or correct a heard amount | Server | `POST .../messages/{id}/amount` |
| Driver Card | Destination shown in the driver's language | Server (cached on phone) | [DriverCard.tsx](frontend/src/components/DriverCard.tsx) |
| After-ride phrases you learned | Rules over ride history | No | [learning.py](backend/app/services/learning.py), [Summary.tsx](frontend/src/pages/Summary.tsx) |
| App in your language | UI strings for the official languages, optional English screens | No | [utils/ui/](frontend/src/utils/ui), [uiMore.ts](frontend/src/utils/uiMore.ts) |
| Setup guide | Spoken step-by-step onboarding | Voice needs internet | [SetupGuide.tsx](frontend/src/components/SetupGuide.tsx), [Onboarding.tsx](frontend/src/pages/Onboarding.tsx) |
| Screen stays on | Wake Lock API | No | [useWakeLock.ts](frontend/src/hooks/useWakeLock.ts) |

---

## 4. The offline layer

### 4.1 How the app switches

```mermaid
flowchart TD
    A["Sentence heard"] --> B{"Server reachable?<br/>(useConnectivity)"}
    B -- yes --> C["Browser STT / server STT"] --> D["POST message → server translation"]
    B -- no --> E{"Offline speech model<br/>has this language?"}
    E -- yes --> F["On-device STT (worker)"]
    E -- no --> X["Hint: download offline speech / language not offline"]
    F --> G{"Translation pack<br/>for this pair?"}
    G -- yes --> H["On-device IndicTrans2 (worker)"]
    G -- no --> Y["OfflineModelMissing: which pack to download"]
    D -- network error --> G
```

A request that fails with a network error mid-ride falls back to on-device translation automatically.

### 4.2 Getting models onto the phone

| Step | How | Code |
|---|---|---|
| Hosting | Not in git. Published to a public Hugging Face repo by `tools/upload_models.py`; the build reads `VITE_OFFLINE_MODEL_URL` and `VITE_OFFLINE_STT_URL` (default `/models/...` on our own server) | [upload_models.py](tools/upload_models.py), [render.yaml](render.yaml) |
| Download | From Settings, with progress. Every file's **SHA-256** is checked against the model's `manifest.json`; the manifest is stored last, so a cache with a manifest is complete | [modelStore.ts](frontend/src/offline/modelStore.ts), [stt/store.ts](frontend/src/offline/stt/store.ts) |
| Storage | Cache Storage: `rs-offline-<model>-v1` (translation), `rs-stt-*` (speech), `rs-ort-runtime-v1` (ONNX Runtime `.mjs` + `.wasm`, ~15 MB). The service worker never deletes these | [constants.ts](frontend/src/offline/constants.ts), [ortRuntime.ts](frontend/src/offline/ortRuntime.ts) |
| Runtime start | ONNX Runtime's files are loaded from the cache (blob URL + `wasmBinary`), so they work with no network. While online, a 72-byte "warm-up" model starts the runtime early | [ortRuntime.ts](frontend/src/offline/ortRuntime.ts), [warmUp.ts](frontend/src/offline/warmUp.ts) |
| Memory | Speech model (~600 MB) loaded only when the ride goes offline, freed 20 s after; translation models preloaded for both directions when the connection drops, freed after 5 min idle | [stt/store.ts](frontend/src/offline/stt/store.ts), [index.ts](frontend/src/offline/index.ts) |
| Threads | `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless` (nginx, FastAPI, Vite) enable multi-threaded WebAssembly | [nginx.conf](frontend/nginx.conf), [web.py](backend/app/web.py), [vite.config.ts](frontend/vite.config.ts) |

### 4.3 Local rides

A ride started with no server is a **local ride** (`local-ride-…` id). It lives only in `localStorage`, never
reaches the server, and every screen checks `isLocalRide()` before calling the API. Messages are translated
on the device; quick phrases come from the cached phrase list. Ended local rides are deleted when the next
one starts. Code: [localRides.ts](frontend/src/offline/localRides.ts), [Home.tsx](frontend/src/pages/Home.tsx),
[useRideConversation.ts](frontend/src/hooks/useRideConversation.ts).

### 4.4 Model build tools

| Folder | What it does |
|---|---|
| [tools/offline-mt](tools/offline-mt) | Exports IndicTrans2 to int8 ONNX with a manifest; generates the lookup tables and test vectors that keep the TypeScript IndicProcessor, Moses normaliser and SentencePiece tokenizer identical to the Python originals |
| [tools/offline-stt](tools/offline-stt) | Prepares IndicConformer (features, CTC vocabularies per language, checks against the model's own preprocessor); `add_english.py` adds Parakeet and only writes it if every test clip is within 10% character error |
| [tools/upload_models.py](tools/upload_models.py) | Uploads all model folders to Hugging Face (skips unchanged files) |

---

## 5. Languages

Defined in [languages.py](backend/app/data/languages.py) and [languages.ts](frontend/src/utils/languages.ts).

| Tier | Languages | Speech to text | Translation | Voice |
|---|---|---|---|---|
| **Official (23)** | Hindi, English, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi, Odia, Urdu, Assamese, Nepali, Konkani, Maithili, Sanskrit, Sindhi, Kashmiri, Dogri, Bodo, Manipuri, Santali | Browser (Web Speech); offline: IndicConformer / Parakeet (English) | Phrasebook + AI; offline: IndicTrans2 | Phone voice → edge-tts |
| **Regional, beta (20)** | Bhojpuri, Rajasthani, Haryanvi, **Chhattisgarhi**, Magahi, Awadhi, Bundeli, Garhwali, **Kumaoni**, Tulu, Kodava, Khasi, Garo, Mizo, Kokborok, Bhili, Gondi, Ho, Mundari, Kurukh | **Gemini audio** on the server; offline: the fallback language's model | AI first (phrasebook falls back to the closest official language); offline: IndicTrans2 via the fallback language | Closest official language's voice |
| **Other** | Any other (the user types its name) | Browser (English locale) | AI only; not offline | English voice |

Each regional language has a `fallback` official language (e.g. Kumaoni → Hindi, Tulu → Kannada, Khasi → English).

---

## 6. Data and storage

| What | Where | Code |
|---|---|---|
| Rides, messages, profiles, trusted contacts, SOS events, delivery log | **SQLite** (local / Docker, WAL mode) or **Postgres** (Render, via `DATABASE_URL`), SQLAlchemy. A small forward-only migration adds new columns on start-up | [db/models.py](backend/app/db/models.py), [db/session.py](backend/app/db/session.py) |
| Identity | No login. Each install makes an anonymous **device id**, sent as `X-Device-Id`; all data is scoped to it | [device.ts](frontend/src/utils/device.ts), [deps.py](backend/app/api/deps.py) |
| Local rides | Browser `localStorage`, this phone only | [localRides.ts](frontend/src/offline/localRides.ts) |
| Settings, cached quick phrases, last Driver Card | Browser `localStorage` | [storage.ts](frontend/src/utils/storage.ts) |
| Offline models and ONNX runtime | Cache Storage (section 4.2) | [frontend/src/offline/](frontend/src/offline) |
| App shell (HTML, JS, CSS, icons, fonts) | Service worker cache (`rs-v2`): pages network-first, assets and fonts cache-first. `/api` is **never** cached | [sw.js](frontend/public/sw.js) |

Users can delete one ride or the whole history (History, or Settings → Privacy), and remove each offline model.

---

## 7. API surface (backend)

All routes are under `/api`. The ride, profile and SOS routes need the `X-Device-Id` header (except the Twilio
callback); the rest don't, though the rate limiter still counts by it.

| Route | Purpose |
|---|---|
| `GET /api/health`, `/status`, `/languages`, `/locale`, `/phrases` | Health (also the connectivity ping), which features are on, language list, GPS → city, quick phrases |
| `POST /api/translate` | One-off translation (destination screen) |
| `POST /api/stt` | Server speech-to-text (Gemini / Whisper) |
| `POST /api/voice` | edge-tts audio clip |
| `GET/POST/DELETE /api/rides`, `GET/DELETE /api/rides/{id}` | Create, list, read, delete rides |
| `POST /api/rides/{id}/messages` | Send a message (speech, typed, quick phrase, reply) |
| `POST /api/rides/{id}/messages/{mid}/retranslate`, `.../amount` | Retranslate (e.g. other language); confirm a fare |
| `POST /api/rides/{id}/end`, `/resume`; `GET /api/rides/{id}/summary` | End or undo end; after-ride summary |
| `GET/PUT /api/profile` | Passenger profile, safe word, trusted contacts |
| `POST/GET /api/sos`, `GET /api/sos/{id}`, `POST /api/sos/{id}/location`, `/cancel` | Raise alert, alert log, live location, "I'm safe" |
| `POST /api/sos/calls/{delivery_id}/gather` | Twilio "pressed 1" callback |
| `GET /api/track/{token}` | Live location for the tracking page |
| `GET /api/navigation/route` | Mocked route |

Route files: [backend/app/api/routes/](backend/app/api/routes).

**Rate limits** ([ratelimit.py](backend/app/core/ratelimit.py)), in memory, per device and per network address:

| Bucket | Routes | Per device | Per address |
|---|---|---|---|
| `ai` | translate, stt, voice, messages, retranslate | 120 / min | 1200 / min |
| `sos` | raise SOS | 6 / 10 min | 30 / 10 min |

---

## 8. Frontend structure

| Area | Files |
|---|---|
| Pages | [Home](frontend/src/pages/Home.tsx) (languages, destination, start ride), [Ride](frontend/src/pages/Ride.tsx) (live conversation), [Summary](frontend/src/pages/Summary.tsx), [History](frontend/src/pages/History.tsx), [Settings](frontend/src/pages/Settings.tsx), [Onboarding](frontend/src/pages/Onboarding.tsx), [SosLog](frontend/src/pages/SosLog.tsx), [Track](frontend/src/pages/Track.tsx) (public) |
| State | [AppContext.tsx](frontend/src/state/AppContext.tsx) (profile, status, toasts), [useRideConversation.ts](frontend/src/hooks/useRideConversation.ts) (ride, messages, online/offline send) |
| API | [client.ts](frontend/src/api/client.ts) (25 s timeout; `ApiError`, `NetworkError`, `OfflineModelMissing`), [types.ts](frontend/src/api/types.ts) |
| Audio / speech | [hooks/](frontend/src/hooks), [audio/](frontend/src/audio) |
| Offline models | [offline/](frontend/src/offline) (translation), [offline/stt/](frontend/src/offline/stt) (speech) |

---

## 9. Deployment

| Mode | How | Config |
|---|---|---|
| Local | `docker compose up --build` → http://localhost:3000 (nginx frontend + FastAPI backend, SQLite in a volume) | [docker-compose.yml](docker-compose.yml), [nginx.conf](frontend/nginx.conf) |
| Hosted (live demo) | **Render** free plan: one Docker image where FastAPI also serves the built app (`STATIC_DIR`), plus a free **Render Postgres** (expires after 30 days). Offline models from Hugging Face | [render.yaml](render.yaml), [deploy/render.Dockerfile](deploy/render.Dockerfile), [web.py](backend/app/web.py) |
| Development | Vite dev server (with the same isolation headers) + `uvicorn` | [vite.config.ts](frontend/vite.config.ts) |

### Keys and what they switch on

| Variable | Switches on | Without it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude translation + replies | Grok, Gemini or Groq, else phrasebook only |
| `GROK_API_KEY` | `xai-…`: Grok (before Gemini). `gsk_…`: Groq (backup after Gemini) | Skipped |
| `GEMINI_API_KEY` | Gemini translation + replies, regional-language STT | Regional languages use the Hindi recogniser |
| `STT_API_KEY` (+ `STT_API_URL`, `STT_MODEL`) | Whisper STT for browsers without Web Speech (OpenAI or Groq) | Browser STT only |
| `TWILIO_*` | Real SMS, WhatsApp and calls | Logged only |
| `PUBLIC_BASE_URL` (Render: `RENDER_EXTERNAL_URL`) | Live map link and "press 1" in alerts | Map pin; an answered call counts as confirmed |
| `DATABASE_URL` | Postgres or another SQLite path | `sqlite:///./data/ridesaathi.db` |
| `VITE_OFFLINE_MODEL_URL`, `VITE_OFFLINE_STT_URL` (build time) | Where phones download offline models | `/models/...` on the same server |
| `CLOUD_VOICE` | edge-tts guide voice (default on) | Phone voice |

On Render, `PORT`, `RENDER_EXTERNAL_URL` and (with the blueprint) `DATABASE_URL` are filled in automatically;
`STATIC_DIR` and `ENVIRONMENT` are set in the Dockerfile. `CORS_ORIGINS` isn't needed there because the app
and the API share one address. The `VITE_*` values are read at build time, so changing them needs a redeploy.

---

## 10. What works without internet today

| Feature | Offline? | Why |
|---|---|---|
| App opens | ✅ | Service worker caches the shell |
| Start a ride | ✅ | Local ride, kept on the phone |
| Quick phrases, last Driver Card | ✅ | Cached in `localStorage` (once loaded online) |
| Speech / noise gate, GPS | ✅ | On-device |
| Speech to text | ✅ with download | IndicConformer (22 languages) + Parakeet (English). Without the download: ❌ |
| Free-form translation | ✅ with download | IndicTrans2 (English + 22 languages; regional via fallback). Without: ❌ |
| New free-form destination | ❌ | Destination translation and phrasebook patterns run on the server |
| Reply suggestions, landmark guard | ❌ | Server / AI only |
| Ride history (server rides) | ❌ | Stored on the server |
| Speaking translations | ⚠️ | Only if the phone has an offline voice for the language |
| Safe word | ✅ detection / ❌ sending | Detected on the phone; Twilio needs internet (manual SMS link needs mobile signal) |
| Tracking map | ❌ | Server + OpenStreetMap tiles |

---

## 11. Remaining work for a fully offline app

### 11.1 Progress against the original plan

| Step | Status |
|---|---|
| On-device speech recognition | ✅ IndicConformer + Parakeet English |
| On-device translation, switch by connectivity | ✅ IndicTrans2, three distilled models |
| Rides stored on the phone | ✅ Local rides (offline only; online rides stay on the server) |
| Number guard on the phone | ✅ [numbers.ts](frontend/src/offline/numbers.ts) |
| Phrasebook, landmark guard, reply rules on the phone | ❌ Still Python on the server |
| Bundled fonts | ❌ Google Fonts (cached by the service worker after first load) |
| Native wrapper (Capacitor) + SIM SMS for SOS | ❌ |
| Regional-language offline STT (SraVaani) and TTS (Indic Parler-TTS) | ❌ |
| Small LM for reply suggestions | ❌ Optional |

### 11.2 Proposed offline model at each remaining step

```mermaid
flowchart LR
    MIC["Mic"] --> STT["On-device STT<br/>IndicConformer ✅ / SraVaani"]
    STT --> MT["On-device translation<br/>IndicTrans2 ✅"]
    MT --> G["Guards: numbers ✅,<br/>landmarks (port to TS)"]
    G --> TTS["Phone voices /<br/>Indic Parler-TTS"]
    MT -.optional.-> SLM["Small LM for replies<br/>Sarvam-1 / Navarasa 2B"]
    SOS["Safe word"] --> SMS["Native SMS via SIM<br/>(no data needed)"]
```

| Step | Today offline | Next | Size (approx.) |
|---|---|---|---|
| Speech → text (regional) | Fallback language's model | **SraVaani-1.0** (IISc + ARTPARK, MIT, 63–65 languages and dialects incl. Chhattisgarhi, Kumaoni, Garhwali, Bhojpuri) | — |
| Translation on better phones | IndicTrans2 distilled | **Sarvam-Translate 4B** | 4B params |
| Reply suggestions | None | Port phrasebook rules to TS, or a small LM: **Sarvam-1 (2B)**, **Navarasa 2.0 (2B)** | ~1–1.5 GB |
| Text → speech | Phone voices (Android offline packs) | **Indic Parler-TTS** for missing languages | varies |
| Phrasebook, landmark guard, replies | Server only | Port to TypeScript | small |
| SOS | `sms:` link | Native `SmsManager` (mobile signal, no data); Twilio when online | — |
| Fonts | Google Fonts | Bundled with the app | small |

### 11.3 Chhattisgarhi and Kumaoni offline

| Need | Chhattisgarhi | Kumaoni |
|---|---|---|
| Speech → text | ✅ SraVaani-1.0 (MIT) | ✅ SraVaani-1.0, ~30% word error rate |
| Translation | ✅ NLLB-200 (`hne_Deva`), **non-commercial license** | ⚠️ Community NLLB fine-tune (Hindi→Kumaoni), **non-commercial license** |
| Text → speech | ⚠️ Community VITS model (MIT), unverified quality | ❌ None found |
| Small LM | ❌ | ❌ |

**Practical approach (current behaviour):** these speakers are handled through **Hindi**, their fallback
language, which most of them understand. Later: SraVaani for listening, and fine-tune IndicTrans2 on
Chhattisgarhi/Kumaoni ride phrases.

### 11.4 Trade-offs to keep in mind

- **Quality:** on-device models are weaker than Claude on code-mixed speech, so the number guard matters more; the landmark guard isn't on the phone yet.
- **Phone limits:** the speech model needs ~600 MB of memory while loaded and the translation models a few hundred MB; budget phones (3–4 GB RAM) cope, 2–4B models won't. Expect a one-time download of roughly 1–2 GB for everything.
- **Licences:** IndicTrans2 and IndicConformer are MIT, Parakeet is CC-BY-4.0 (attribution needed); NLLB-200 and some community fine-tunes are non-commercial.
- **Model lists change quickly:** recheck the versions and supported languages before building on them.
