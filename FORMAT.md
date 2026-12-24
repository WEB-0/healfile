# The healfile format

This is a draft. It can still change until the first release.

## Writing

1. Let `n` be the length of the file divided by 223, rounded down, plus 1.
2. Append a byte 1, and then zeros until there are `223 * n` bytes.
3. These bytes form `n` words that lie side by side. Counted from 0, byte `p` belongs to word `p % n`, and its place there is `p / n`, rounded down. So each word has 223 bytes.
4. Give each word 32 more bytes for repair, at the places 223 to 254, laid out in the same way. Now there are `255 * n` bytes.

The bytes for repair are a Reed-Solomon code over the field with 256 elements:

- Two bytes are added with exclusive or, and subtracting is the same. They are multiplied as polynomials modulo `x^8 + x^4 + x^3 + x^2 + 1` (0x11d). Below, `2^i` is a power in this field.
- A word is a polynomial whose highest coefficient is the byte at place 0.
- The generator is the product of `x - 2^i` for `i` from 0 to 31. The bytes for repair are the remainder of the first 223 bytes, times `x^32`, divided by the generator. So a whole word is 0 at `2^0` to `2^31`.

## Reading

1. Refuse if the length is 0 or no multiple of 255. Otherwise `n` is the length divided by 255.
2. For each word, find the valid word that differs from it in at most 16 places. There is never more than one. If a word has none, refuse.
3. Put the first 223 places of the mended words back in order, and remove the zeros at the end. Refuse if no byte is left, or if the last one is not 1. Remove that 1.
4. Refuse if `n` is not what step 1 of writing gives for the result.

One run of up to `16 * n` bytes hits each word at most 16 times. So whatever is written over it, reading gives the original.

This doesn't hold for bytes that are lost or added, since all the bytes behind them move. And if a word has more than 16 wrong bytes, reading almost always refuses, but it can also give another file. For a word of random bytes, the chance that some valid word is near enough is about 1 in 38 trillion. It is higher if the file is mostly zeros and its end is overwritten with zeros, since a word of zeros is valid. The format can't show that this happened. A hash of the original can.

## Test values

The five bytes `hello` become 255 bytes: `hello`, a byte 1, 217 zeros, and these 32 bytes.

```text
b2 cd e1 b8 d3 6f b1 b2 91 cd 42 1d bb 45 90 20
26 2d 3c 6b fc 65 c1 15 f7 65 dc 79 9a 32 92 ab
```

The SHA-256 of all 255 bytes is `229a247b861946c6f33aa84a65b09778a85ecc6227fafa2335cfa638eca2d73d`. The proof checker computes the same bytes from [the definition](healfile/specs/Format.antt), in [Example.antt](healfile/proofs/Example.antt).

The 223 bytes from 0 to 222 become 510 bytes, in two words. Their SHA-256 is `4c33b62495418c62cebcfd9e03edce371b78f1f80fe13374a1d64d82f38d6290`.
