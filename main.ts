// Bulk IBAN checksum validator (ISO 13616 mod-97), fastest-CPU entry.
//
// Contract: one candidate per input line; strip spaces (U+0020 only),
// uppercase, answer "<CC> VALID" / "<CC> INVALID" per line (empty lines
// included), CC = first two cleaned characters when both are A-Z, else
// "XX". Valid iff cleaned length is 15..34, shape is
// ^[A-Z]{2}[0-9]{2}[A-Z0-9]+$, and the rearranged value (first four
// characters moved to the end, A-Z -> 10..35) is 1 mod 97.
//
// Method: one pass over the raw input bytes, no string decoding, no
// regex, no BigInt. A 256-entry table folds uppercasing and character
// classification into one lookup: digits map to 0..9, letters of either
// case to 10..35, space/newline/invalid get sentinel codes. The BBAN
// (everything from character 4 on) feeds an incremental mod-97
// remainder as it streams by, reduced lazily only when it nears the
// small-integer limit; the 4-character head (country + check digits)
// is applied last, which is exactly the rearrangement the checksum
// defines. Answers go byte by byte into a growable output buffer and
// are flushed with a single write.
//
// Graded runs read /input/<id>.in and write /output/<id>.out (id from
// argv, else the .in file waiting in /input). For local tries, pass an
// input path containing "/" plus an output path, or pipe stdin when no
// /input directory exists.

import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const arg = process.argv[2];
let input;
let outputPath = null; // null means stdout (local stdin mode)
if (arg !== undefined && arg.includes("/")) {
  input = readFileSync(arg);
  outputPath = process.argv[3] ?? null;
} else {
  let id = arg;
  if (id === undefined) {
    try {
      const name = readdirSync("/input").find((n) => n.endsWith(".in"));
      if (name !== undefined) id = name.slice(0, -3);
    } catch {
      id = undefined;
    }
  }
  if (id === undefined) {
    input = readFileSync(0);
  } else {
    input = readFileSync(`/input/${id}.in`);
    outputPath = `/output/${id}.out`;
  }
}

// Byte -> value: 0..9 digits, 10..35 letters (either case),
// 253 space, 254 newline, 255 anything else (incl. non-ASCII bytes).
const T = new Uint8Array(256).fill(255);
for (let i = 0; i < 10; i++) T[48 + i] = i;
for (let i = 0; i < 26; i++) {
  T[65 + i] = 10 + i;
  T[97 + i] = 10 + i;
}
T[32] = 253;
T[10] = 254;
// Output buffer, grown on demand: a typical answer is about half the
// input line's size, but empty-line-heavy input answers 11 bytes per
// 1-byte line, so finishLine checks room and doubles when needed.
let out = Buffer.allocUnsafe((input.length >> 1) + 64);
let o = 0;

// Per-line state.
let n = 0; // cleaned length so far
let v0 = 0; // value of 1st cleaned char (10..35 iff a letter)
let v1 = 0; // value of 2nd cleaned char
let d2 = 0; // value of 3rd cleaned char (check digit 1)
let d3 = 0; // value of 4th cleaned char (check digit 2)
let ok = 1; // shape still matches ^[A-Z]{2}[0-9]{2}[A-Z0-9]*$
let rem = 0; // BBAN value so far, reduced mod 97 lazily

function finishLine() {
  let valid = 0;
  if (ok === 1 && n >= 15 && n <= 34) {
    // Apply the head last: country letters expand to two digits each,
    // then the two check digits.
    let r = (rem % 97) * 100 + v0;
    r = (r % 97) * 100 + v1;
    r = (r % 97) * 10 + d2;
    r = (r % 97) * 10 + d3;
    valid = r % 97 === 1 ? 1 : 0;
  }
  if (o + 11 > out.length) {
    const grown = Buffer.allocUnsafe(out.length * 2 + 64);
    out.copy(grown, 0, 0, o);
    out = grown;
  }
  if (v0 >= 10 && v0 <= 35 && v1 >= 10 && v1 <= 35) {
    out[o++] = v0 + 55;
    out[o++] = v1 + 55;
  } else {
    out[o++] = 88; // X
    out[o++] = 88; // X
  }
  out[o++] = 32; // space
  if (valid === 1) {
    out[o++] = 86; // V
    out[o++] = 65; // A
    out[o++] = 76; // L
    out[o++] = 73; // I
    out[o++] = 68; // D
  } else {
    out[o++] = 73; // I
    out[o++] = 78; // N
    out[o++] = 86; // V
    out[o++] = 65; // A
    out[o++] = 76; // L
    out[o++] = 73; // I
    out[o++] = 68; // D
  }
  out[o++] = 10; // \n
  n = 0;
  v0 = 0;
  v1 = 0;
  d2 = 0;
  d3 = 0;
  ok = 1;
  rem = 0;
}

const len = input.length;
for (let i = 0; i < len; i++) {
  const v = T[input[i]];
  if (v < 36) {
    if (n < 4) {
      if (n === 0) {
        v0 = v;
        if (v < 10) ok = 0;
      } else if (n === 1) {
        v1 = v;
        if (v < 10) ok = 0;
      } else if (n === 2) {
        d2 = v;
        if (v >= 10) ok = 0;
      } else {
        d3 = v;
        if (v >= 10) ok = 0;
      }
    } else if (ok === 1 && n <= 34) {
      // Digits shift one decimal place, letters two.
      rem = rem * (v < 10 ? 10 : 100) + v;
      // Keep rem a small integer: reduce before it can overflow.
      if (rem >= 10000000) rem %= 97;
    }
    n++;
  } else if (v === 254) {
    finishLine();
  } else if (v !== 253) {
    // Invalid character: poisons the shape; a leading one also
    // forfeits the country code (v0/v1 stay non-letter).
    ok = 0;
    n++;
  }
  // v === 253: space, stripped.
}
// Rules promise a trailing LF; tolerate a final unterminated line.
if (len > 0 && input[len - 1] !== 10) finishLine();

const result = out.subarray(0, o);
if (outputPath === null) writeFileSync(1, result);
else writeFileSync(outputPath, result);
