/**
 * Best guess whether earphones or a headset are connected, from device labels.
 *
 * Browsers don't report the audio route directly. Labels such as "Bluetooth headset",
 * "Wired headphones" or "AirPods" appear only once microphone permission is granted.
 * Built-in "earpiece" and "speaker" devices are ignored. Errs towards false: a wrong
 * "yes" could play a private confirmation out loud.
 */
const HEADSET = /headphone|earphone|earbud|\bbuds\b|airpods|bluetooth|hands-?free|wired headset|headset/i;
const BUILT_IN = /earpiece|speaker|built-in|internal/i;

export async function earphonesLikely(): Promise<boolean> {
  try {
    const devices = await navigator.mediaDevices?.enumerateDevices();
    if (!devices) return false;
    return devices.some(
      (d) => (d.kind === "audiooutput" || d.kind === "audioinput") && HEADSET.test(d.label) && !BUILT_IN.test(d.label),
    );
  } catch {
    return false;
  }
}

/** wa.me needs the number with country code and digits only; Indian numbers default to +91. */
export function whatsappNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}
