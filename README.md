# healfile

**A file that comes back after it was damaged.** healfile puts about 14 % of repair data behind a file. If one stretch of up to 6 % goes bad later, or if up to 3 % are lost or added in one place, you still get every byte of the original. With too much damage it refuses. The chance that you get a wrong file instead is [less than 1 in 100 million](#limits), unless another protected file is mixed in, such as an older version.

[한국어](README.ko.md) · [Format](FORMAT.md) · [What is proved](#what-is-proved) · [Limits](#limits)

[![Two photos of the Earth. On the left the damaged copy, mostly pink. On the right the file after restore, whole again.](https://web-0.github.io/healfile/preview.jpg)](https://web-0.github.io/healfile/)

**[Damage a file in your browser](https://web-0.github.io/healfile/)** and watch it come back. The page runs a JavaScript version that isn't proved.

The programs `protect` and `restore` are written in [Rattle](https://github.com/anthropics/rattle). That you get every byte back within these limits doesn't rest on tests. It is proved for every file, down to the bytes of the executables. There is [one exception](#what-is-proved): after bytes were lost or added, another file can fit as well by chance.

> **Early work.** A later release can have another format, and Rattle itself is a research preview without a security audit. Always keep the original somewhere else too.

## Try it

```sh
curl -LO https://github.com/WEB-0/healfile/releases/download/v0.2.0/healfile-v0.2.0-x86_64-linux.tar.gz
tar xzf healfile-v0.2.0-x86_64-linux.tar.gz
```

On Linux, with an x86-64 processor that has AVX2, use the proved programs. They need nothing else to run.

```sh
healfile-v0.2.0/protect < photo.jpg > photo.heal
healfile-v0.2.0/restore < photo.heal > photo-again.jpg
```

**Behind `>`, always give a new name.** The shell empties that file before the program even starts. With the same name on both sides, all of the file is lost, and `protect` still ends with status 0. If you write over the original, and `restore` then finds too much damage, the original is lost as well.

The programs take no file names themselves, so without `<` they wait for input. They print no message, only a status. `echo $?` shows it right after the command. A message like `No such file or directory` comes from the shell. It means that the program didn't even start.

| Status | Means |
|---|---|
| 0 | It worked. |
| 1 | A read or a write failed, for example because the disk is full. The new file isn't complete, so delete it. |
| 2 | `restore` can't tell what the file was: there is too much damage, this never was a protected file, or two files fit after bytes were lost or added. The new file is empty. |
| any other | The program couldn't run, or it was stopped, for example because memory ran out. Delete the new file. |

If the disk can't read a part of the protected file any more, `restore` ends with status 1. Then copy the file with [GNU ddrescue](https://www.gnu.org/software/ddrescue/), which goes around that part, and restore the copy. Make it as long as the file, since `restore` copes with only half as much damage if bytes are missing:

```sh
ddrescue --extend-outfile=$(stat -c %s photo.heal) photo.heal copy.heal copy.map
```

If the end of the protected file is missing, for example because a download broke off, `restore` still gives the original with up to 3 % missing. With up to 6 %, first make a copy that is as long as the file was before, here 175185 bytes, and restore that:

```sh
cp photo.heal copy.heal
truncate -s 175185 copy.heal
```

With up to 12 % missing, the original itself is still whole at the front.

With a file of 20 MB on GitHub's machines, `protect` takes about 1 second, and `restore` about 3. With 6 % overwritten, or with one byte lost, it takes 10 to 25.

On other computers, use `heal.py`. It needs only Python 3, and has the same format. It isn't proved, but tested against the proved programs. On Windows, write `curl.exe` for `curl`, and `py` for `python3`.

```sh
python3 healfile-v0.2.0/python/heal.py protect photo.jpg photo.heal
python3 healfile-v0.2.0/python/heal.py restore photo.heal photo-again.jpg
```

`heal.py` has the same statuses 0, 1 and 2, and says what went wrong. It also ends with 1 if memory runs out, or if the new name is taken, since it never writes over a file that exists. After status 1 there is nothing to delete, because it deletes its own unfinished file. It is slow if there is much damage, or if bytes were lost or added: 20 MB with 6 % overwritten, or with one byte lost, take a minute or two.

**Keep the archive too, in two places.** It has everything you need to get your files back, even if a later release has another format. But nothing repairs the archive itself. This release has the same format as the first one, so it restores what that one protected as well.

### Check the download, or build it yourself

For each release, GitHub checks every proof from nothing, builds the archive, and signs it. [GitHub's command line](https://cli.github.com) can check that signature, once you have logged in with `gh auth login`:

```sh
gh attestation verify healfile-v0.2.0-x86_64-linux.tar.gz --repo WEB-0/healfile
```

Building takes 16 GB of memory, and about a quarter of an hour the first time. The programs are then `bazel-bin/protect/protect` and `bazel-bin/restore/restore`.

```sh
git clone --branch v0.2.0 https://github.com/WEB-0/healfile.git
cd healfile
ci/toolchain.sh                        # puts Rattle next to this folder, and bazel if you have none
export PATH=$PATH:$PWD/../rattle/bin
bazel build //protect //restore        # checks every proof
```

## What is proved

Of the two executables, for all input:

- **`protect` writes exactly the format,** as [Format.antt](healfile/specs/Format.antt) defines it.
- **`restore` writes the file that fits.** A file fits if its protected form is as long as what `restore` read, and differs from it in at most 16 bytes of each word. A word is 255 bytes that lie spread over the file. There is never more than one such file.
- **If none fits, `restore` looks for a place where bytes were lost or added.** There it puts in zeros for what is missing, or takes out what is too much, so that the length is right again. It writes a file only if that one fits then.
- **The status is 2 only if no file fits the bytes as they are.** If all that happened is that up to 3.13 % were lost or added in one place, it is 2 only if by chance another file fits too.
- **The status is 1 only if a read or a write failed.** Even then, whatever is already written is the start of a correct output.
- **They read standard input and write standard output.** They open no other file and no connection.
- **They never panic and have no memory errors.** They can still stop early if memory runs out. Only the functions that compute are proved to come to an end, not the loops that read and write.

From this follow [six theorems](healfile/proofs/Promises.antt) about files of every size and content:

| Theorem | In words |
|---|---|
| `any_one_run` | Overwrite one run of up to 6.27 % of a protected file with anything: `restore` gives the original. |
| `comes_back` | Change up to 16 bytes in each word, anywhere: `restore` gives the original. |
| `any_one_splice` | Lose one run of up to 3.13 %, or add up to 3.13 % of anything in one place, or both at the same place: `restore` gives the original, unless by chance another file also fits once the length is set right. |
| `one_lost_byte` | Lose one byte, wherever it was: the same. |
| `original_first` | The original stands unchanged at the front, so you can get it out without this tool. |
| `unharmed` | Without any damage, a file fits its own protected form. |

After bytes were lost or added, another file can fit too, but only if the checksum that `protect` writes behind a file happens to be right for that one as well. If that file fits the bytes as they are, you get it instead of the original. If it fits only once the length is set right, `restore` refuses, or still gives the original.

You don't have to read the proofs, since every build checks them. To know what they promise, read these, about 370 lines in all. The words about system calls are [Rattle's own](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/library/std/specs/System/Io.antt).

- the lines above the code of [protect](protect/src/main.rt) and [restore](restore/src/main.rt), and [what `Exits` and `OnCourse` mean there](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/examples/zlib/cli/specs/Filter.antt)
- the format in [Format.antt](healfile/specs/Format.antt), with the bytes for repair in [Code.antt](coilmend/specs/Code.antt) and [Field.antt](coilmend/specs/Field.antt), `differences` in [Mend.antt](coilmend/specs/Mend.antt) and `AreBytes` in [Bytes.antt](coilmend/specs/Bytes.antt)
- what the six theorems say in [Promises.antt](healfile/proofs/Promises.antt)

[GitHub builds everything after each change](https://github.com/WEB-0/healfile/actions). It also [runs both programs](ci/damage.py) on files that it damages, [plants mistakes](ci/mistakes.py) in the code that the proofs have to refuse, and [compares the six theorems](ci/format.sh) with what they said before.

### What you still have to trust

- Rattle's proof checker, and its model of the processor and of Linux. [Its authors list what can go wrong](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md).
- The compiler that checks and builds all this. There is no official download, so [this one](ci/toolchain.env) comes from the authors of coilmend, [who also wrote the code that mends the words](#credits-and-license), and its hash is checked. A [second check](ci/format.sh) of the theorems does without it.
- Bazel and GitHub's machines, which run all this. The download comes from there too.

## Limits

- If bytes were lost or added in several places, `restore` usually can't help.
- After bytes were lost or added, `restore` has to try many places. That takes longer than a usual repair, and someone can make a file with which it takes hours.
- It does not help when the whole disk is gone. A second copy on another disk does.
- A small file grows by more than 14 %, to at least 255 bytes. In one of less than about 57 KB, a whole block of 4 KB that goes bad is not covered. A block that is missing is covered from about 114 KB on.
- With damage in many places, the limit is 16 bytes in each word, not 6 % in total.
- Damage beyond the limit can by chance look like the protected form of another file. `restore` notices that by a checksum, but once in about 4 billion times the checksum is right by chance too. Then you get the wrong file, with status 0. If the length has changed as well, `restore` may have to check the checksums of several such files, up to about 20. Even then, the chance of a wrong file is less than 1 in 100 million. These numbers are calculated and tested, not proved.
- If much of the damaged file comes from the protected form of another file, you can get that other file, with status 0, since its checksum is right. That can be an older version, if writing the new one over it stopped halfway. And if you protected a file twice, and then lost about 10 to 15 % of it at the end, a single `restore` can give you the very first file.
- The checksum also can't show that someone changed the file on purpose. To notice any of these last three cases, keep a hash of the original somewhere else, and compare.
- The whole file has to fit into memory a few times over.

## Credits and license

The hardest theorem, that a word of 255 bytes with up to 16 wrong ones can be mended, and the code that does it are the work of the [coilmend](https://github.com/iluebbe/coilmend) authors. Their library is in the folder [coilmend](coilmend), as [NOTICE](NOTICE) says.

[OpenAI Codex](https://github.com/codex) tested the [browser demo](https://web-0.github.io/healfile/) and compared its JavaScript implementation with the Rattle programs of the first release on 36 files.

[Apache License 2.0](LICENSE)
