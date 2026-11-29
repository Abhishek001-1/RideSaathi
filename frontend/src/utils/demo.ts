import { api } from "../api/client";
import type { OutputMode } from "../api/types";

/** Creates the scripted demo ride and returns the URL to open it. */
export async function startDemoRide(outputMode: OutputMode): Promise<string> {
  const script = await api.demoScript();
  const ride = await api.createRide({
    passenger_lang: script.passenger_lang,
    driver_lang: script.driver_lang,
    output_mode: outputMode,
    destination_text: script.destination,
    is_demo: true,
  });
  return `/ride/${ride.id}?demo=1`;
}
