import { describe, expect, it } from "vitest";
import type { LangCode } from "../api/types";
import { anaCommandIn, commandIn, guideLine, guideSpeaks, nameIn, talksOver, withoutEcho } from "./guide";
import { LANGUAGES } from "./languages";

describe("anaCommandIn", () => {
  it.each([
    "Ana hold",
    "ana, hold",
    "Anna hold",
    "Aana hold",
    "Ana please hold",
    "Ana hold on",
    "Ana wait",
    "Ana pause",
    "and a hold",
    "on hold",
    "On hold.",
    "अना होल्ड",
    "आना रुको",
    "अन्ना होल्ड",
    "ಅನಾ ಹೋಲ್ಡ್",
    "அனா ஹோல்ட்",
    "అనా హోల్డ్",
    // Heard over Ana's own voice: the end of her line, then the passenger.
    "What's your mobile number? Say the digits Ana hold",
  ])("hears hold in %j", (text) => {
    expect(anaCommandIn(text)).toBe("hold");
  });

  it.each(["Ana start", "anna start", "Ana, resume", "Ana wake up", "Ana continue", "अना स्टार्ट", "अना शुरू", "అనా స్టార్ట్"])(
    "hears start in %j",
    (text) => {
      expect(anaCommandIn(text)).toBe("start");
    },
  );

  it.each([
    "",
    "Ana",
    "hold",
    "start",
    "wait",
    "my name is Anna",
    "please wait my name is Ana",
    "Ana start the ride",
    "Ana, start ride",
    "I was on hold with the bank today",
    "Hannah Montana",
    "Ana Sharma",
    "Kannada",
    "Hindi",
  ])("ignores %j", (text) => {
    expect(anaCommandIn(text)).toBeNull();
  });

  // Ana's own lines come back through the microphone: none may put her on hold or wake her.
  const KEYS = [
    "askLang", "notCaughtLang", "gotLang", "gotLangEnglish", "askDriver", "driverGuess", "driverSame", "driverGot",
    "notCaught", "askName", "confirm", "sayAgain", "askPhone", "badPhone", "heard", "badStart", "askContact",
    "askContactPhone", "ownNumber", "askSafe", "askNewSafe", "safeShort", "testSafe", "needThis", "pageDone",
    "askVoice", "bye", "metYou", "thanks", "safeSet", "notCaught2", "noProblem",
  ] as const;
  const VARS = { lang: "Kannada", city: "Bengaluru", value: "Ana", name: "Ana", digits: "9 8 7", word: "blue umbrella", button: "Test" };
  const langs = LANGUAGES.map((l) => l.code as LangCode).filter((code) => guideSpeaks(code));

  it("speaks in more than English", () => {
    expect(langs.length).toBeGreaterThan(5);
  });

  it.each(langs)("never triggers on Ana's own lines in %s", (lang) => {
    for (const key of KEYS) {
      const line = guideLine(key, lang, VARS);
      expect(anaCommandIn(line), `${lang}.${key}: ${line}`).toBeNull();
    }
  });

  it("never triggers on the hello", () => {
    expect(
      anaCommandIn(
        "Hi, I'm Ana, your RideSaathi! I'll help you talk to your driver in their language, and keep you safe on every ride. Let's get started!",
      ),
    ).toBeNull();
  });
});

describe("commandIn", () => {
  it("no longer has stop / silence commands", () => {
    expect(commandIn("stop")).toBeNull();
    expect(commandIn("silence")).toBeNull();
    expect(commandIn("mute")).toBeNull();
  });

  it("still understands the setup commands", () => {
    expect(commandIn("next")).toBe("next");
    expect(commandIn("go back")).toBe("back");
    expect(commandIn("say again")).toBe("repeat");
    expect(commandIn("skip")).toBe("skip");
    expect(commandIn("start the ride")).toBe("startRide");
  });
});

describe("withoutEcho", () => {
  const ASK_NAME = "What's your name?";
  it.each([
    ["What's your name? Nidhi", ASK_NAME, "Nidhi"],
    ["what's your name nidhi sharma", ASK_NAME, "nidhi sharma"],
    ["Nidhi", ASK_NAME, "Nidhi"],
    // a recogniser's spelling of her words still counts as her
    ["whats your naam Nidhi", ASK_NAME, "Nidhi"],
    ["Hi which language do you speak Hindi", "Hi! Which language do you speak? Just say it, like Hindi, Tamil or English.", "Hindi"],
    // single words she also said stay: the passenger's "yes" over "Say yes to keep it"
    ["yes", "Your safe word is blue umbrella. Say yes to keep it, or say a new one.", "yes"],
    ["my name is Nidhi", ASK_NAME, "my name is Nidhi"],
    ["आपका ड्राइवर कौन-सी भाषा बोलता है कन्नड़", "आपका ड्राइवर कौन-सी भाषा बोलता है? बोलकर बताइए, या नीचे चुनिए।", "कन्नड़"],
    ["What's your mobile number? Say the digits", "What's your mobile number? Say the digits.", ""],
  ])("%j while she said %j → %j", (heard, spoken, rest) => {
    expect(withoutEcho(heard, spoken)).toBe(rest);
  });
});

describe("talksOver", () => {
  it.each(["Nidhi Sharma", "Hindi", "yes", "no", "9876543210", "next", "my name is Nidhi"])("%j is the passenger talking", (t) => {
    expect(talksOver(t)).toBe(true);
  });
  it.each(["", "the", "um", "Nidhi"])("%j alone is not enough to cut her off", (t) => {
    expect(talksOver(t)).toBe(false);
  });
});

describe("nameIn (the app's own understanding, when the AI can't help)", () => {
  it.each([
    ["Nidhi", "Nidhi"],
    ["nidhi sharma", "Nidhi Sharma"],
    ["My name is aniket sharma", "Aniket Sharma"],
    ["मेरा नाम अनिकेत है", "अनिकेत"],
    ["hi so I'm Nidhi and my number is 98765 43210", "Nidhi"],
    ["okay my name is Ravi, and I live in Pune", "Ravi"],
    ["this is Anand", "Anand"],
    ["I am Priya 98765", "Priya"],
  ])("%j → %j", (said, name) => {
    expect(nameIn(said)).toBe(name);
  });
});
