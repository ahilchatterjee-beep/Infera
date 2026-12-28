import { HOSTED_MAX_TOKENS, spaceMode } from './space';
// Match the request limits in engine/config.py. Character estimates are for
// display only. The server counts actual tokens after applying the template.
export const INPUT_TOKENS = 8192;
export const DEFAULT_OUTPUT_TOKENS = spaceMode ? 128 : 1024;
export const MAX_OUTPUT_TOKENS = spaceMode ? HOSTED_MAX_TOKENS : 4096;
export const outputLabel = MAX_OUTPUT_TOKENS.toLocaleString('en-US');

// Older clients saved 32 even when the user never changed the default.
// Mark the migration so selecting 32 again remains an explicit preference.
export function savedOutputLimit(value?: number, migrated = false): number {
  if (value === undefined || (!migrated && value === 32)) return DEFAULT_OUTPUT_TOKENS;
  return Math.min(MAX_OUTPUT_TOKENS, value);
}
export const MESSAGE_CHARS = 32768;
export const HISTORY_TURNS = 128;
export const inputLabel = INPUT_TOKENS.toLocaleString('en-US');
export const charLabel = MESSAGE_CHARS.toLocaleString('en-US');
