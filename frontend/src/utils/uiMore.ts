import type { LangCode } from "../api/types";
import type { UIKey } from "./languages";
import { as } from "./ui/as";
import { doi } from "./ui/doi";
import { gu } from "./ui/gu";
import { kok } from "./ui/kok";
import { ks } from "./ui/ks";
import { mai } from "./ui/mai";
import { ml } from "./ui/ml";
import { mr } from "./ui/mr";
import { ne } from "./ui/ne";
import { or } from "./ui/or";
import { pa } from "./ui/pa";
import { sa } from "./ui/sa";
import { sd } from "./ui/sd";
import { ur } from "./ui/ur";

/**
 * UI strings for the languages added after the first six. Each file is typed
 * Record<UIKey, string>, so the type check fails if a string is missing or misspelt.
 * Bodo, Manipuri and Santali have no file yet: their screens fall back to English
 * until a native speaker can write them (their driver phrases are in the phrasebook).
 */
export const MORE_UI: Partial<Record<LangCode, Record<UIKey, string>>> = {
  mr, gu, ml, pa, or, ur, as, ne, kok, mai, sa, sd, ks, doi,
};
