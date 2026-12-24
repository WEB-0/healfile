# healfile

**A file that comes back after it was damaged.** healfile puts about 14 % of repair data behind a file. If one stretch of up to 6 % goes bad later, you still get every byte of the original. With too much damage it refuses. The chance that you get a wrong file instead is [at most about 1 in 4 billion](#limits), unless an older version is mixed in.

[한국어](README.ko.md) · [Format](FORMAT.md) · [What is proved](#what-is-proved) · [Limits](#limits)

The programs `protect` and `restore` are written in [Rattle](https://github.com/anthropics/rattle). Their promise doesn't rest on tests. It is proved for every file and all damage, down to the bytes of the executables.

> **Early work.** The format can still change, and Rattle itself is a research preview without a security audit. Always keep the original somewhere else too.

## Try it

This version in Python 3 runs anywhere and has the same format. It isn't proved, but tested against the proved programs.

```sh
git clone https://github.com/WEB-0/healfile.git
cd healfile
python3 python/heal.py protect photo.jpg photo.heal
python3 python/heal.py restore photo.heal photo-again.jpg
```

The proved programs run on Linux on an x86-64 processor with AVX2. There is no download yet. Building them takes 16 GB of memory, and about a quarter of an hour the first time.

```sh
ci/toolchain.sh                   # puts Rattle next to this folder
bazel build //protect //restore   # checks every proof
bazel-bin/protect/protect < photo.jpg > photo.heal
bazel-bin/restore/restore < photo.heal > photo-again.jpg
```

**Never write over the original.** The shell empties the file behind `>` before `restore` even starts. If too much is damaged then, you lose the original as well. The Python version never writes over a file that exists.

With a file of 20 MB on GitHub's machines, `protect` takes about 1 second, and `restore` about 3. With 6 % overwritten it takes about 16.

These programs print no message, only a status. `echo $?` shows it right after the command.

| Status | Means |
|---|---|
| 0 | It worked. |
| 1 | A read or a write failed. |
| 2 | `restore` found no file that fits: there is too much damage, or this never was a protected file. It has written nothing, so the new file is empty. |

## What is proved

Of the two executables, for all input:

- **`protect` writes exactly the format,** as [Format.antt](healfile/specs/Format.antt) defines it.
- **`restore` writes the one file that fits, or ends with status 2 because none does.** A file fits if its protected form is as long as what `restore` read, and differs from it in at most 16 bytes of each word. A word is 255 bytes that lie spread over the file.
- **The status is 1 only if a read or a write failed.** Even then, whatever is already written is the start of the right output.
- **They read standard input and write standard output.** They open no other file and no connection.
- **They never panic and have no memory errors.** They can still stop early if memory runs out. Only the functions that compute are proved to come to an end, not the loops that read and write.

From this follow [four theorems](healfile/proofs/Promises.antt) about files of every size and content:

| Theorem | In words |
|---|---|
| `any_one_run` | Overwrite one run of up to 6.27 % of a protected file with anything: `restore` gives the original. |
| `comes_back` | Change up to 16 bytes in each word, anywhere: `restore` gives the original. |
| `original_first` | The original stands unchanged at the front, so you can get it out without this tool. |
| `unharmed` | Without any damage, a file fits its own protected form. |

You don't have to read the proofs, since every build checks them. To know what they promise, read these, about 300 lines in all. The words about system calls are [Rattle's own](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/library/std/specs/System/Io.antt).

- the lines above the code of [protect](protect/src/main.rt) and [restore](restore/src/main.rt), and [what `Exits` and `OnCourse` mean there](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/examples/zlib/cli/specs/Filter.antt)
- the format in [Format.antt](healfile/specs/Format.antt), with the bytes for repair in [Code.antt](coilmend/specs/Code.antt) and [Field.antt](coilmend/specs/Field.antt), `differences` in [Mend.antt](coilmend/specs/Mend.antt) and `AreBytes` in [Bytes.antt](coilmend/specs/Bytes.antt)
- what the four theorems say in [Promises.antt](healfile/proofs/Promises.antt)

[GitHub builds everything after each change](https://github.com/WEB-0/healfile/actions), and once a week from nothing. It also [runs both programs](ci/damage.py) on files that it damages, [plants mistakes](ci/mistakes.py) in the code that the proofs have to refuse, and [compares the four theorems](ci/format.sh) with what they said before.

### What you still have to trust

- Rattle's proof checker, and its model of the processor and of Linux. [Its authors list what can go wrong](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md).
- The compiler that checks and builds all this. There is no official download, so [this one](ci/toolchain.env) comes from the authors of coilmend, and its hash is checked. A [second check](ci/format.sh) of the theorems does without it.
- Bazel and GitHub's machines, which run all this.

## Limits

- It repairs bytes that changed in place. If bytes were lost or added, everything behind them moves, and it can't help.
- It does not help when the whole disk is gone. A second copy on another disk does.
- A small file grows by more than 14 %, to at least 255 bytes. In one of less than about 57 KB, the loss of a whole block of 4 KB is not covered.
- With damage in many places, the limit is 16 bytes in each word, not 6 % in total.
- Damage beyond the limit can by chance look like the protected form of another file. `restore` notices that by a checksum, but once in about 4 billion times that is right by chance too. Then you get the wrong file, with status 0. This number is calculated, not proved.
- If much of the damaged file comes from an older protected version, for example because writing the new one over it stopped halfway, you can get the older version, with status 0. Its checksum is right.
- The checksum doesn't show either that someone changed the file on purpose. A hash of the original shows both, if you keep it somewhere else and compare.
- The whole file has to fit into memory a few times over.

## Plan

- [x] The format and its promise, proved
- [x] `protect` and `restore` for files of every size, proved down to the bytes of the executables
- [x] A checksum in the format, so that `restore` notices by itself if it has the wrong file
- [ ] Downloads, so that nobody has to build them

## Credits and license

The hardest theorem, that a word of 255 bytes with up to 16 wrong ones can be mended, and the code that does it are the work of the [coilmend](https://github.com/iluebbe/coilmend) authors. Their library is in the folder [coilmend](coilmend), as [NOTICE](NOTICE) says.

[Apache License 2.0](LICENSE)
