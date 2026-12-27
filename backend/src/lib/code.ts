import { randomInt } from "node:crypto";

// No vowels or look-alikes: codes are read aloud and should not spell words.
const ALPHABET = "bcdfghjkmnpqrstvwxz";

const group = (length: number) =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** e.g. `bcdf-ghjk-mnpq`: 12 random letters, about 51 bits. */
export const generateMeetingCode = () => [group(4), group(4), group(4)].join("-");
