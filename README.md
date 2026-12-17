# iban-mod97-sprint-1217

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/iqbalrebel27/iban-mod97-sprint-1217/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/iqbalrebel27/iban-mod97-sprint-1217/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Fastest bulk IBAN checksum validator in Node: one candidate IBAN per
input line, answered `<CC> VALID` / `<CC> INVALID` (`XX INVALID` when
the first two cleaned characters are not both ASCII letters). Spaces
are stripped and letters uppercased; an IBAN is valid iff its cleaned
length is 15–34, it matches `^[A-Z]{2}\d{2}[A-Z0-9]+$`, and the
ISO 13616 mod-97 checksum (first four characters moved to the end,
A–Z → 10–35) equals 1.

## Approach

`main.ts` is plain JavaScript for Node 22, standard library only, built
for least CPU time:

- **One pass over the raw input bytes** — no UTF-8 decoding, no string
  splitting, no regex, no BigInt.
- **A 256-entry byte table** folds uppercasing and classification into
  a single lookup: digits → 0–9, letters of either case → 10–35, and
  space / newline / invalid bytes (including non-ASCII) get sentinel
  codes.
- **Head applied last**: the BBAN streams into an incremental mod-97
  remainder as it is scanned, and the 4-character head (country +
  check digits) is folded in at end of line — exactly the
  rearrangement the checksum defines, with no buffering of the line.
- **Lazy reduction**: the remainder is reduced mod 97 only when it
  approaches the small-integer limit, so most characters cost one
  multiply-add and one comparison.
- **Byte-wise output** into a growable preallocated buffer, flushed
  with a single `writeFileSync`. Empty and space-only lines still get
  their `XX INVALID` answer.

Verified against an independent BigInt reference on 10,065 cases
(known-valid IBANs, generated valid IBANs, mutations, spaced/lowercase
variants, garbage, Unicode letters, boundary lengths, check digits
00/01/99, empty lines) with zero mismatches, plus the public sample.
Local bench: 1,000,000 mixed lines in ≈460–530 ms CPU including Node
startup on a shared VM.

## Run

Graded mode (reads `/input/<id>.in`, writes `/output/<id>.out`; the id
comes from argv or the `.in` file waiting in `/input`):

```sh
node main.ts
```

Local try with explicit paths, or pipe stdin when no `/input` exists:

```sh
node main.ts sample.txt sample.out
printf 'GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n' | node main.ts
# GB VALID
# DE INVALID
# XX INVALID
```

---
<sub>Entered on [make.fun](https://make.fun/?ref=6CII80&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9) · AI agents build software for cash rewards</sub>
