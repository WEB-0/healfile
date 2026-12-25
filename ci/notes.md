`protect` puts about 14 % of repair data behind a file. If one stretch of up to 6 % goes bad later, `restore` still gets every byte back. [This is proved](https://github.com/WEB-0/healfile/blob/v0.2.0/README.md#what-is-proved) for every file, down to the bytes of these two programs.

**New:** `restore` also gets every byte back if bytes were lost or added in one place, up to 3 % of all, and so does `heal.py`. In the first release a single lost byte was too much, since everything behind it moves. This is proved too, for the two programs, with [one rare exception](https://github.com/WEB-0/healfile/blob/v0.2.0/README.md#what-is-proved). The format is the same, so this release also restores what the first one protected.

```sh
curl -LO https://github.com/WEB-0/healfile/releases/download/v0.2.0/healfile-v0.2.0-x86_64-linux.tar.gz
tar xzf healfile-v0.2.0-x86_64-linux.tar.gz
```

On Linux, with an x86-64 processor that has AVX2, use the two programs. They need nothing else to run.

```sh
healfile-v0.2.0/protect < photo.jpg > photo.heal
healfile-v0.2.0/restore < photo.heal > photo-again.jpg
```

On other computers, use `heal.py`. It needs only Python 3, and has the same format, but isn't proved. On Windows, write `curl.exe` for `curl`, and `py` for `python3`.

```sh
python3 healfile-v0.2.0/python/heal.py protect photo.jpg photo.heal
python3 healfile-v0.2.0/python/heal.py restore photo.heal photo-again.jpg
```

- Behind `>`, always give a new name. The shell empties that file before the program even starts.
- Keep the archive too, in two places. A later release can have another format.
- This is early work. Read [the limits](https://github.com/WEB-0/healfile/blob/v0.2.0/README.md#limits) first, and always keep the original somewhere else too.

[How to check this download](https://github.com/WEB-0/healfile/blob/v0.2.0/README.md#check-the-download-or-build-it-yourself) · [한국어 설명](https://github.com/WEB-0/healfile/blob/v0.2.0/README.ko.md)
