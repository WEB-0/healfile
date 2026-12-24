# healfile

**A file that comes back after it was damaged.** healfile puts about 14 % of repair data behind a file. If one stretch of up to 6 % goes bad later, you still get every byte of the original. If there is too much damage, it refuses.

[한국어](README.ko.md) · [Format](FORMAT.md) · [What is proved](#what-is-proved) · [Limits](#limits)

> **Early work.** The format and its promise are proved. What you can run today is a Python version, and that is not proved. The goal is a program in [Rattle](https://github.com/anthropics/rattle) with a proof about the finished executable. It does not exist yet. Always keep the original somewhere else too.

## Try it

Python 3 is enough, with no extra packages.

```sh
git clone https://github.com/WEB-0/healfile.git
cd healfile
python3 python/heal.py protect < photo.jpg > photo.heal
python3 python/heal.py restore < photo.heal > photo-again.jpg
```

If `restore` cannot get the file back, it writes nothing and ends with status 2.

## What is proved

The proofs are about the format. They hold for files of every size and content.

| Theorem | In words |
|---|---|
| `any_one_run` | Overwrite one run of up to 6.27 % of the protected file with anything: `restore` gives the original. |
| `sixteen_in_each` | Change up to 16 bytes in each word of 255 bytes, anywhere: `restore` gives the original. |
| `exactly` | If `restore` gives a file, then what it read differs from the protected form of that file only inside this limit. If there is no such file, it refuses. |
| `original_first` | The original stands unchanged at the front, so you can get it out without this tool. |

The definitions and the promise are in [Heal.antt](math/src/Heal.antt), 117 lines. The proofs are in [HealProofs.antt](math/src/HealProofs.antt). They are written in AnTT, the proof language of Rattle, and use no axioms and no holes.

To check them, clone the [official repository](https://github.com/anthropics/rattle) next to this one, build `antt` as its `antt/README.md` says, and run this in the folder `math`. The commit that was used here is `3237c1496`.

```sh
antt check --no-cache src
```

The Python version is only tested. This compares it with values that the proof checker computed, and then tries random files and random damage for 20 seconds.

```sh
python3 python/try.py
```

## Limits

- It repairs bytes that changed in place. If bytes were lost or added, everything behind them moves, and it refuses.
- It does not help when the whole disk is gone. A second copy on another disk does.
- In a file of less than about 57 KB, the loss of a whole block of 4 KB is not covered.
- With damage in many places, the limit is 16 bytes in each word, not 6 % in total.
- Damage beyond the limit could, in theory, turn the data into the protected form of another file, and then you would get that one. This never happened in the tests. A separately stored hash of the original would show it.
- Rattle itself is a research preview that nobody has audited.

## Plan

- [x] The format and its promise, proved
- [ ] A Rattle program that only copies its input, proved down to the bytes of the executable, on GitHub's machines. Everything else depends on this step.
- [ ] `protect` and `restore` for files of up to 222 bytes, which fit into one word
- [ ] Files of every size
- [ ] Speed, and real photos

## Credits and license

The hardest theorem, that a word of 255 bytes with up to 16 wrong ones can be mended, is the work of the [coilmend](https://github.com/iluebbe/coilmend) authors. Their proofs are in [math/src/coilmend](math/src/coilmend), unchanged. See [NOTICE](NOTICE).

[Apache License 2.0](LICENSE)
