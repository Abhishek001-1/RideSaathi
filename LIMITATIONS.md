# Limitations

What doesn't work yet in RideSaathi's safety messaging (passenger name and phone, trusted contacts, SMS,
WhatsApp), why, and what lifts each limit. Messages go through Twilio, and we are on its free
**Limited trial**.

## 1. The passenger's phone number is not verified

The passenger types their own number, and the app checks only that it looks like a real phone number. It
**does not check that the number belongs to them** (no OTP code), so someone could enter a wrong number or
someone else's.

Phone verification is **not implemented yet because it is a paid service**: Twilio **Verify** is not
available on the free Limited trial.

What still protects against a wrong number: the "you were added as a safety contact" message to each contact
includes the passenger's name and number, so the contact will notice if it's wrong.

**Lifted by:** a paid Twilio account with a Verify service (or an Indian provider's OTP product), then a
"Send code" step next to the passenger's phone number in onboarding and Settings. Verify is also the most
reliable way to get codes to Indian numbers, because the codes go out with templates already registered for
India's DLT rules.

## 2. SOS alerts: what is still missing

When an alert is raised, every trusted contact gets an SMS and a WhatsApp message with a link to a live map
(`/track/<token>`), and contacts are called one by one (retry once after a minute, then the next contact) until
someone confirms. "I'm safe" texts every contact and the map stops showing the location. What is not there yet:

| Limitation | Why | Lifted by |
|---|---|---|
| The **live map link is only sent when the app is hosted** (e.g. Render). Run locally, messages carry a map pin of where the alert was raised | Contacts' phones can't open an address on your computer | Running on Render, or setting `PUBLIC_BASE_URL` |
| The position updates **only while the ride screen is open** on the passenger's phone (every 10 s). A test alert from Settings shows one fixed position | Browsers stop sharing location from a closed page | A native app with background location |
| The map draws the **path only from when the contact opened it** | The server keeps only the latest position | Storing the position history during an alert |
| Map tiles come from **OpenStreetMap's free servers** | Fine for a demo; their fair-use policy doesn't allow heavy production use | A paid tile provider (MapTiler, Mapbox, Google) |
| The vehicle number and driver name are **not in the alert** | The app doesn't collect them yet | Saying the plate at ride start |
| **"Press 1" works only on the hosted app** | Twilio has to reach the server over the internet to report the key press. Locally it can't, so an answered call counts as confirmed (even if voicemail answered) | Running on Render, or setting `PUBLIC_BASE_URL` to a public https address |
| The call shows the **passenger's own number only if it is a Verified Caller ID** in the Twilio account; otherwise the Twilio number | Twilio only lets an account show numbers it has verified. Indian networks may still replace an international caller ID | Adding the passenger's number in Console → Phone Numbers → Verified Caller IDs |
| **Call voices for Kannada, Tamil, Telugu and Bengali are untested** | They use Twilio's Google voices, which we haven't heard on a real call yet. Every call also plays the alert in English | A test call per language |
| On a **trial account**, every call first plays a Twilio trial message and asks the contact to press a key before our alert plays | Twilio trial rule | Upgrade |
| An SMS may stay at **"sent" instead of "delivered"** in the SOS log | Some Indian networks don't return delivery receipts, and RideSaathi follows each message for 2 minutes only. WhatsApp reports "delivered" and "read" reliably | Twilio status callbacks on the hosted app, kept for longer |

## 2b. Safe-word false alarms

A mistaken alert now phones someone's family, so the safe word is matched strictly: its words must be next to
each other and in order, it must be 2 or more words, and a partial transcript ("umbrella" for "blue umbrella")
is never used to match. What is left:

| Limitation | Why | Lifted by |
|---|---|---|
| Speech recognition can still **mishear another phrase as the safe word** | The browser's recognition is not perfect, especially in road noise | A short delay before calls start, during which "I'm safe" cancels them (texts still go at once) |
| An alert is **sent at once, with no countdown** | The safe word is meant to be silent; a visible countdown would tell the driver | "I'm safe" is one tap on the ride screen, the home screen and the SOS log, and tells every contact |
| A **one-word safe word saved earlier still works** until it is changed | Older versions allowed it | Settings now asks for 2 or more words before saving |

## 3. Twilio trial limits

| Limit | Effect | Workaround / lifted by |
|---|---|---|
| Messages only go to **verified numbers** (up to 5, in your own country) | A judge's phone won't get anything unless it was verified in advance | Add demo phones under Console → Phone Numbers → Verified Caller IDs, or upgrade |
| Every message starts with *"Sent from your Twilio trial account"* | Looks less polished in a demo | Upgrade |
| The trial **expires after 30 days** | Keys stop working | Upgrade before then |
| SMS comes from a **US number** | Indian carriers may filter it under **DLT** rules | Check delivery in Console → Try out SMS → Logs; rely on WhatsApp if SMS is blocked |
| **WhatsApp sandbox**: each contact must first send `join <word>` to the sandbox number | Contacts who haven't joined get nothing | Have every demo contact join; the opt-in lasts about **3 days**, so re-join on the morning of a demo |
| **WhatsApp 24-hour window**: freely written messages only go through within 24 h of the contact's last message | An alert to a contact who has been quiet longer may fail | Have demo contacts message the sandbox shortly before the demo |

## 4. Not ready for production in India

| Channel | Needed for production |
|---|---|
| SMS | Sender and message templates registered on DLT, or an Indian provider (MSG91, Gupshup, Exotel) that handles it |
| WhatsApp | A WhatsApp Business sender with Meta-approved message templates instead of the sandbox |
| Phone verification | Twilio Verify (or the Indian provider's OTP product) on a paid account, plus the code step in the app |

## 5. Offline translation

The on-device translators (AI4Bharat IndicTrans2, distilled: Indic-Indic 320M, En-Indic 200M,
Indic-En 200M, all int8; see [tools/offline-mt](tools/offline-mt/README.md)) are a fallback for
when the server can't be reached.

| Limit | Why | What lifts it |
|---|---|---|
| **With only the English pack, Indian ↔ Indian goes through English** (two models in a row; lower confidence) | Saves the 320M download | Downloading the "Between Indian languages" pack too |
| **Regional languages are translated as their official fallback** (Bhojpuri → Hindi, Khasi → English) | The model doesn't know them | A model trained on them |
| **One-time downloads of a few hundred MB per pack** | The models themselves; they stay on the phone until removed in Settings | A smaller (distilled further or 4-bit) model |
| **Slower than online** | Runs on the phone's CPU, one sentence at a time (greedy decoding) | WebGPU, or a native app with ONNX Runtime Mobile |
| **Speech recognition itself may need internet** | Browser speech recognition is often a cloud service; typing always works offline | On-device speech recognition |
| **Rides must start online.** Losing the connection mid-ride is covered; a new ride can't be created offline (Home still translates the destination) | Rides live on the server | Local rides that sync later |
| **Amounts aren't extracted and offline messages aren't saved on the server** | Done by the server | Syncing offline messages when back online |
| **Real-model quality not yet measured** | The models are gated on Hugging Face; the export needs the owner's login | Run `export_indictrans2.py` (it reports chrF vs float32), then `npm test` |

## Setup

Each value is optional: whatever is missing is simulated (logged only), and the app keeps working. Add them to
`.env`, or to the Render service's Environment, then restart (`docker compose up --build`).

```
TWILIO_ACCOUNT_SID=AC...           # Console home → Account Info
TWILIO_AUTH_TOKEN=...              # Console home → Account Info (keep secret, never commit)
TWILIO_SMS_FROM=+1...              # the trial phone number
TWILIO_WHATSAPP_FROM=+14155238886  # Messaging → Try it out → Send a WhatsApp message
TWILIO_VOICE_FROM=                 # number for SOS calls; empty = TWILIO_SMS_FROM
PUBLIC_BASE_URL=                   # public https address, for "press 1" (filled in automatically on Render)
```

Settings → App status shows "SMS key not set" for as long as SMS is still simulated.

## Languages added later

Marathi, Gujarati, Malayalam, Punjabi, Odia and Urdu were added after the first six, then the rest of India's 22
scheduled languages: Assamese, Nepali, Konkani, Maithili, Sanskrit, Sindhi, Kashmiri, Dogri, Bodo, Manipuri and Santali.

| Limitation | Why | Lifted by |
|---|---|---|
| **Their phrasebook and screen text were machine-written** and have not yet been checked by native speakers | Added quickly before the finale | A native speaker reviewing at least the safety and driver-facing phrases |
| **Kashmiri, Dogri, Bodo, Manipuri and Santali are Beta.** Their driver phrases are a rough first draft and may be wrong | Little written material in these languages to draw on | A native speaker rewriting the phrasebook entries for each |
| **Bodo, Manipuri and Santali screens are in English** (their driver phrases are translated) | Better English than guessed text | Screen text written by a native speaker (`frontend/src/utils/ui/`) |
| **Most phones can't speak or hear the newer languages.** Assamese, Konkani, Maithili, Sanskrit, Sindhi, Kashmiri, Dogri, Bodo, Manipuri and Santali usually have no voice or speech recognition; Odia and Punjabi vary by phone | Depends on the voices and speech packs on the phone and browser | The app already warns about a missing voice and falls back to showing the screen and typing |
| **Alert calls for these languages are in English only** | A Twilio voice name that doesn't exist makes the whole call fail | Checking Twilio's voice list and adding a call script per language |
| **Languages sharing a script are told apart by marker words**, so a short sentence with none (e.g. Maithili "नहि भैया।") counts as the ride's language for that script | Devanagari is shared by 8 languages, Bengali script by 2, Perso-Arabic by 3 | Voice ID, which already decides who spoke |

## Regional languages and "Other"

Bhojpuri, Rajasthani, Haryanvi, Chhattisgarhi, Magahi, Awadhi, Bundeli, Garhwali, Kumaoni, Tulu, Kodava, Khasi, Garo,
Mizo, Kokborok, Bhili, Gondi, Ho, Mundari and Kurukh, plus any language typed under **Other**.

| Limitation | Why | Lifted by |
|---|---|---|
| **They need internet and an AI key.** Offline, or with no key, the driver gets the closest official language's phrase instead (Kumaoni → Hindi) | No hand-written phrasebook for them | Native speakers writing phrasebook entries |
| **Screens are in the closest official language**, not the regional one | Little reliable written material for 180 screen texts per language | Screen text written by native speakers |
| **Speech is recognised and spoken as the official fallback** (a Kumaoni speaker is heard by the Hindi recogniser and read by a Hindi voice) | No phone or browser offers these languages | Using a speech model trained on them |
| **Translation quality varies a lot.** The AI knows Bhojpuri or Tulu far better than Ho or Kurukh, and a typed "Other" language may be one it barely knows | Little training material for many of them | Checking with speakers; marking weak ones in the app |
| **Only Shillong (Khasi), Tura (Garo) and Aizawl (Mizo) pick a regional language from GPS.** Elsewhere the official language is kept | Drivers there usually also speak the official language, which works offline | A per-city choice backed by local knowledge |
