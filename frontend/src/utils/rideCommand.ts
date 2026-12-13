import { describe, expect, it } from "vitest";
import { rideCommandIn } from "./guide";

describe("rideCommandIn", () => {
  it.each([
    ["Ana hold", "hold"],
    ["anna pause", "hold"],
    ["Ana resume", "resume"],
    ["Ana start", "resume"],
    ["Ana switch to voice mode", "voice"],
    ["Ana switch on voice mode", "voice"],
    ["Ana voice", "voice"],
    ["Ana text mode", "text"],
    ["Ana go to text mode please", "text"],
    ["Ana end", "end"],
    ["Ana stop", "end"],
    ["Ana end the ride", "end"],
    ["Ana ruko", "hold"],
    ["Ana ruk jao", "hold"],
    ["अना रुको", "hold"],
    ["आना रुक जाओ", "hold"],
    ["Ana chalu karo", "resume"],
    ["Ana shuru karo", "resume"],
    ["अना चालू करो", "resume"],
    ["Ana voice mode pe karo", "voice"],
    ["Ana awaaz mode", "voice"],
    ["अना वॉइस मोड पर करो", "voice"],
    ["Ana text mode pe karo", "text"],
    ["अना टेक्स्ट मोड", "text"],
    ["Ana ride khatam karo", "end"],
    ["Ana band karo", "end"],
    ["अना राइड खत्म करो", "end"],
    ["अना बंद करो", "end"],
  ])("%j → %s", (text, cmd) => {
    expect(rideCommandIn(text)).toBe(cmd);
  });

  it.each(["hold on please", "switch to voice mode", "stop here", "please wait", "turn left at the signal", "Ana is my name", "yahan ruko", "gaadi band karo", "मुझे यहाँ आना है", "बस स्टैंड पर रुको"])(
    "ignores %j",
    (text) => {
      expect(rideCommandIn(text)).toBeNull();
    },
  );
});
