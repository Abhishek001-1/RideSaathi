import type { LangCode } from "../api/types";
import type { UIKey } from "./languages";
import { gu } from "./ui/gu";
import { ml } from "./ui/ml";
import { mr } from "./ui/mr";
import { or } from "./ui/or";
import { pa } from "./ui/pa";
import { ur } from "./ui/ur";

/**
 * UI strings for the languages added after the first six. Each file is typed
 * Record<UIKey, string>, so the type check fails if a string is missing or misspelt.
 */
export const MORE_UI: Partial<Record<LangCode, Record<UIKey, string>>> = { mr, gu, ml, pa, or, ur };
