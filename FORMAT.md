# The healfile format

This is a draft. It can still change until the first release.

## Writing

1. Let `n` be the length of the file divided by 223, rounded down, plus 1.
2. Append a byte 1, and then zeros until there are `223 * n` bytes.
3. These bytes form `n` words that lie side by side. Byte `p` belongs to word `p % n`, and its place there is `p / n`. So each word has 223 bytes.
4. Give each word 32 more bytes for repair, at the places 223 to 254, laid out in the same way. Now there are `255 * n` bytes.

The bytes for repair are a Reed-Solomon code over the field with 256 elements:

- Two bytes are added with exclusive or. They are multiplied as polynomials modulo `x^8 + x^4 + x^3 + x^2 + 1` (0x11d).
- A word is a polynomial whose highest coefficient is the byte at place 0.
- The generator is the product of `x - 2^i` for `i` from 0 to 31. The bytes for repair are the remainder of the first 223 bytes, times `x^32`, divided by the generator. So a whole word is 0 at `2^0` to `2^31`.

## Reading

1. Refuse if the length is 0 or no multiple of 255. Otherwise `n` is the length divided by 255.
2. For each word, find the valid word that differs from it in at most 16 places. There is never more than one. If a word has none, refuse.
3. Put the first 223 places of the mended words back in order. Remove the zeros at the end, and then one byte 1. Refuse if another byte stands there.
4. Refuse if `n` is not what step 1 of writing gives for the result.

One run of up to `16 * n` damaged bytes hits each word at most 16 times. That is why it can always be mended.

## Test value

The five bytes `hello` become 255 bytes: `hello`, a byte 1, 217 zeros, and these 32 bytes.

```text
b2 cd e1 b8 d3 6f b1 b2 91 cd 42 1d bb 45 90 20
26 2d 3c 6b fc 65 c1 15 f7 65 dc 79 9a 32 92 ab
```

The SHA-256 of all 255 bytes is `229a247b861946c6f33aa84a65b09778a85ecc6227fafa2335cfa638eca2d73d`.

The proof checker computes the same bytes from [the definition](healfile/specs/Format.antt), in [Example.antt](healfile/proofs/Example.antt).
