# The healfile format

This is the format of release 0.2.0. The first release has the same one. A later release can have another, but the programs of 0.2.0 will still restore what they protected, so keep them with your files.

## Writing

1. Append the checksum of the file, in 4 bytes with the lowest first. It is the CRC-32 of zip and gzip files. That of the nine bytes `123456789` is 0xcbf43926.
2. Let `n` be the length so far divided by 223, rounded down, plus 1.
3. Append a byte 1, and then zeros until there are `223 * n` bytes.
4. These bytes form `n` words that lie side by side. Counted from 0, byte `p` belongs to word `p % n`, and its place there is `p / n`, rounded down. So each word has 223 bytes.
5. Give each word 32 more bytes for repair, at the places 223 to 254, laid out in the same way. Now there are `255 * n` bytes.

The bytes for repair are a Reed-Solomon code over the field with 256 elements:

- Two bytes are added with exclusive or, and subtracting is the same. They are multiplied as polynomials modulo `x^8 + x^4 + x^3 + x^2 + 1` (0x11d). Below, `2^i` is a power in this field.
- A word is a polynomial whose highest coefficient is the byte at place 0.
- The generator is the product of `x - 2^i` for `i` from 0 to 31. The bytes for repair are the remainder of the first 223 bytes, times `x^32`, divided by the generator. So a whole word is 0 at `2^0` to `2^31`. Any 255 bytes for which that holds are a valid word.

## Reading

1. Refuse if the length is 0 or no multiple of 255. Otherwise `n` is the length divided by 255.
2. For each word, find the valid word that differs from it in at most 16 places. There is never more than one. If a word has none, refuse.
3. Put the first 223 places of the mended words back in order, and remove the zeros at the end. Refuse if no byte is left, or if the last one is not 1. Remove that 1.
4. Refuse if `n` is not what step 2 of writing gives for the length of the result.
5. Refuse if fewer than 4 bytes are left, or if the last 4 are not the checksum of the bytes before them. Otherwise those before are the file.

One run of up to `16 * n` bytes hits each word at most 16 times. So whatever is written over it, reading gives the original.

## Reading after bytes were lost or added

If bytes were lost or added, all the bytes behind them have moved, and the steps above refuse. So set the length right first, and try again. The first release doesn't do this.

1. Try each `n` from the length divided by 263, rounded up, to the length divided by 247, rounded down. Leave out the `n` with which the length is `255 * n` already.
2. With each of them, try the 18 places `0`, `15 * n`, `30 * n` and so on up to `255 * n`.
3. Keep as many bytes from the front as the place says, or all of them if there are fewer. Right after them, put in a zero for each missing byte, or take out as many bytes as there are too many. Now there are `255 * n` bytes.
4. Go on with steps 2 to 5 of reading. If they refuse, go on with the next try.
5. If these tries gave one file, once or several times, that is the file. Refuse if they gave none, or two different ones.

This gives the original if one run of up to `8 * n` bytes was lost, wherever it was, or if up to `8 * n` bytes were added in one place, or both at the same place, unless another file with a right checksum comes out by chance. One of the 18 places is always at most 8 rows of `n` bytes away from the damage. With that one, the wrong bytes are again one run of up to `16 * n`.

Most tries fail at the first word that you look at. It is quickest to start with the last words: with the bytes for repair left out, there are at most 222 zeros at the end, and a 1 before them. After that, look at a few words from all over the file.

## When a wrong file comes out

If a word has more than 16 wrong bytes, step 2 of reading almost always refuses, but it can also find another valid word. For a word of random bytes the chance is about 1 in 38 trillion. It is far higher if the file is mostly zeros and its end is overwritten with zeros, since a word of zeros is valid. This is what the checksum is for: if a wrong file comes out by chance, its checksum is right only about once in 4 billion times. After bytes were lost or added, there can be several such files to check, up to about 20, since there are many places to try.

The checksum can't help if at most 16 bytes of each word differ from the protected form of another file, as they are or once the length is set right. That can happen when a new version was only partly written over an older one, or when a file was protected twice and its end is missing. Then that other file comes out, and its checksum is right. The checksum doesn't show either that someone changed the file on purpose. A hash of the original shows all of this.

## Test values

The five bytes `hello` become 255 bytes: `hello`, the checksum `86 a6 10 36`, a byte 1, 213 zeros, and these 32 bytes.

```text
85 cf 61 f0 94 e1 91 9d b4 63 00 62 00 cd c7 23
be 08 2b 2a 70 8a 98 e4 80 8b 65 3b 07 7e 09 4f
```

The SHA-256 of all 255 bytes is `7850bd3de321fcfb371aec532d3f6c709915972036a7ff4154d0c0e6efa4f7f6`. The proof checker computes the same bytes from [the definition](healfile/specs/Format.antt), in [Example.antt](healfile/proofs/Example.antt).

The 223 bytes from 0 to 222 become 510 bytes, in two words. Their SHA-256 is `1567c4888b519bbf0d69314f7ba3ce80fc0ff059b325c6a1005bf7901be78702`.
