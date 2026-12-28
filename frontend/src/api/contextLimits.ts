// Match the request limits in engine/config.py. Character estimates are for
// display only. The server counts actual tokens after applying the template.
export const INPUT_TOKENS = 8192;
export const MESSAGE_CHARS = 32768;
export const HISTORY_TURNS = 128;
export const inputLabel = INPUT_TOKENS.toLocaleString('en-US');
export const charLabel = MESSAGE_CHARS.toLocaleString('en-US');
