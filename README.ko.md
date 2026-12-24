# healfile

**망가져도 되살아나는 파일.** 파일 뒤에 원본의 약 14%만큼 복구용 데이터를 붙여 둡니다. 나중에 연속된 한 구간이 전체의 6%까지 망가져도 원본을 한 바이트도 빠짐없이 되살립니다. 너무 많이 망가졌으면 복구를 거부합니다. 거부하지 않고 엉뚱한 파일을 내놓을 확률은 [1억분의 1](#한계)도 되지 않습니다. 다만 예전 버전의 내용이 섞여 있으면 예전 버전이 나올 수 있습니다.

[English](README.md) · [파일 형식](FORMAT.md) · [증명된 것](#증명된-것) · [한계](#한계)

[![지구 사진 두 장. 왼쪽은 거의 분홍색이 된 망가진 파일, 오른쪽은 온전하게 되살린 파일.](https://web-0.github.io/healfile/preview.jpg)](https://web-0.github.io/healfile/?lang=ko)

**[브라우저에서 파일을 직접 망가뜨려 보세요.](https://web-0.github.io/healfile/?lang=ko)** 되살아나는 것을 바로 볼 수 있습니다. 이 페이지에서는 증명되지 않은 자바스크립트 버전이 돌아갑니다.

`protect`와 `restore`는 [Rattle](https://github.com/anthropics/rattle)로 만든 프로그램입니다. 이 한도 안에서는 반드시 원본이 돌아온다는 것을 테스트가 아니라 증명으로 확인했습니다. 어떤 파일이든 성립하고, 소스 코드뿐 아니라 실행 파일의 바이트까지 증명했습니다.

> **아직 초기 단계입니다.** 이후 릴리스에서 파일 형식이 바뀔 수 있고, Rattle 자체도 보안 감사를 받지 않은 연구용 공개판입니다. 원본은 꼭 다른 곳에도 보관하세요.

## 바로 써 보기

```sh
curl -LO https://github.com/WEB-0/healfile/releases/download/v0.1.0/healfile-v0.1.0-x86_64-linux.tar.gz
tar xzf healfile-v0.1.0-x86_64-linux.tar.gz
```

AVX2를 지원하는 x86-64 리눅스에서는 증명된 프로그램을 쓰세요. 따로 설치할 것은 없습니다.

```sh
healfile-v0.1.0/protect < photo.jpg > photo.heal
healfile-v0.1.0/restore < photo.heal > photo-again.jpg
```

**`>` 뒤에는 항상 새 파일 이름을 적으세요.** 셸은 프로그램을 시작하기도 전에 그 파일부터 비웁니다. `<`와 `>`에 같은 이름을 쓰면 내용이 모두 사라지는데도 `protect`는 종료 코드 0으로 끝납니다. `restore`의 `>` 뒤에 원본 파일의 이름을 적으면, 너무 많이 망가져서 복구하지 못할 때 원본까지 잃습니다.

두 프로그램은 파일 이름을 직접 받지 않아서, `<`가 없으면 입력을 기다립니다. 메시지 없이 종료 코드만 남기는데, 명령 바로 다음에 `echo $?`를 실행하면 볼 수 있습니다. `No such file or directory` 같은 메시지는 셸이 내는 것이고, 프로그램이 시작되지도 않았다는 뜻입니다.

| 종료 코드 | 뜻 |
|---|---|
| 0 | 성공 |
| 1 | 읽기나 쓰기가 실패함(디스크가 가득 찬 경우 등). 새 파일은 완전하지 않으니 지울 것 |
| 2 | `restore`가 원본을 되살리지 못함. 너무 많이 망가졌거나, 바이트가 [빠지거나 끼어들었거나](#한계), 원래 보호된 파일이 아님. 새 파일은 비어 있음 |
| 그 밖의 값 | 실행되지 못했거나 도중에 멈춤(메모리가 모자란 경우 등). 새 파일은 지울 것 |

디스크가 보호된 파일의 일부를 아예 읽지 못하면 `restore`는 종료 코드 1로 끝납니다. 그럴 때는 읽지 못하는 부분을 건너뛰는 [GNU ddrescue](https://www.gnu.org/software/ddrescue/)로 파일을 복사한 다음, 그 복사본을 되살리세요. 복사본의 길이는 원래 파일과 같아야 합니다.

```sh
ddrescue --extend-outfile=$(stat -c %s photo.heal) photo.heal copy.heal copy.map
```

GitHub의 컴퓨터에서 20MB 파일로 재 보니 `protect`는 약 1초, `restore`는 약 3초 걸렸습니다. 6%를 덮어쓴 파일을 되살릴 때는 약 16초 걸렸습니다.

그 밖의 컴퓨터에서는 파이썬으로 만든 `heal.py`를 쓰세요. 파이썬 3만 있으면 되고, 파일 형식은 똑같습니다. 증명한 것은 아니고, 증명된 프로그램과 결과가 같은지 테스트했습니다. 윈도우에서는 `curl` 대신 `curl.exe`, `python3` 대신 `py`라고 쓰세요.

```sh
python3 healfile-v0.1.0/python/heal.py protect photo.jpg photo.heal
python3 healfile-v0.1.0/python/heal.py restore photo.heal photo-again.jpg
```

`heal.py`는 이미 있는 파일에 덮어쓰지 않고 오류를 내며 끝납니다. 많이 망가진 파일을 되살릴 때는 느려서, 6%를 덮어쓴 20MB 파일이면 1~2분 걸립니다.

**내려받은 압축 파일도 두 곳에 보관해 두세요.** 파일을 되살리는 데 필요한 것이 들어 있어서, 이후 릴리스에서 형식이 바뀌어도 되살릴 수 있습니다. 다만 압축 파일 자체가 망가지면 고칠 방법이 없습니다.

### 내려받은 파일 확인하기, 직접 빌드하기

릴리스를 낼 때마다 GitHub가 증명을 처음부터 모두 검사하고, 압축 파일을 만들어 서명합니다. 이 서명은 [GitHub 명령줄 도구](https://cli.github.com)로 확인할 수 있습니다. 먼저 `gh auth login`으로 로그인해야 합니다.

```sh
gh attestation verify healfile-v0.1.0-x86_64-linux.tar.gz --repo WEB-0/healfile
```

직접 빌드하려면 메모리 16GB가 필요하고, 처음에는 15분쯤 걸립니다. 만들어진 프로그램은 `bazel-bin/protect/protect`와 `bazel-bin/restore/restore`입니다.

```sh
git clone --branch v0.1.0 https://github.com/WEB-0/healfile.git
cd healfile
ci/toolchain.sh                        # 이 폴더 옆에 Rattle을 받는다. bazel이 없으면 그것도 받는다
export PATH=$PATH:$PWD/../rattle/bin
bazel build //protect //restore        # 증명을 모두 검사하며 빌드한다
```

## 증명된 것

아래 내용은 이 저장소에 있는 코드에 관한 것입니다. 릴리스 0.1.0은 빠지거나 끼어든 바이트를 아직 찾지 못하며, 거기서 증명된 것은 [릴리스 0.1.0의 README](https://github.com/WEB-0/healfile/blob/v0.1.0/README.ko.md#증명된-것)에 있습니다.

두 실행 파일 모두, 입력이 무엇이든 다음이 성립합니다.

- **`protect`는 정해진 형식 그대로 씁니다.** 그 형식은 [Format.antt](healfile/specs/Format.antt)에 정의되어 있습니다.
- **`restore`는 들어맞는 파일을 출력합니다.** 어떤 파일의 보호본(`protect`가 쓴 결과)을 `restore`가 읽은 데이터와 비교했을 때, 길이가 같고 서로 다른 바이트가 묶음마다 16개 이하이면, 그 파일이 들어맞는다고 봅니다. 묶음은 파일 곳곳에 흩어진 255바이트입니다. 이렇게 들어맞는 파일은 많아야 하나입니다.
- **들어맞는 파일이 없으면, 바이트가 빠지거나 끼어든 곳을 찾아봅니다.** 그곳에 0을 채우거나 남는 바이트를 빼서 길이를 맞춘 다음, 그렇게 해서 들어맞는 파일만 출력합니다.
- **종료 코드 2는 읽은 데이터에 그대로 들어맞는 파일이 없을 때만 나옵니다.** 한 곳에서 3.13%까지 빠지거나 끼어들었을 뿐이라면, 우연히 다른 파일까지 들어맞을 때만 나옵니다.
- **종료 코드 1은 읽기나 쓰기가 실패했을 때만 나옵니다.** 그때도 이미 쓴 내용은 올바른 출력의 앞부분입니다.
- **표준 입력을 읽고 표준 출력에 쓰기만 합니다.** 다른 파일을 열거나 네트워크에 연결하지 않습니다.
- **패닉이나 메모리 오류가 없습니다.** 다만 메모리가 모자라면 중간에 멈출 수 있습니다. 계산하는 함수가 반드시 끝난다는 것도 증명했지만, 읽고 쓰는 반복문은 거기까지 증명하지 않았습니다.

여기서 [여섯 가지 정리](healfile/proofs/Promises.antt)가 나옵니다. 파일의 크기나 내용이 어떻든 성립합니다.

| 정리 | 말로 하면 |
|---|---|
| `any_one_run` | 보호된 파일의 한 구간(최대 6.27%)을 아무 값으로나 덮어써도 `restore`가 원본을 돌려줍니다 |
| `comes_back` | 묶음마다 16바이트까지는 어디가 바뀌어도 `restore`가 원본을 돌려줍니다 |
| `any_one_splice` | 한 구간(최대 3.13%)이 빠지거나, 한 곳에 아무 값이나 최대 3.13%까지 끼어들거나, 같은 곳에서 둘 다 일어나도 `restore`가 원본을 돌려줍니다. 길이를 맞췄을 때 우연히 다른 파일까지 들어맞는 경우만 예외입니다 |
| `one_lost_byte` | 어디에서든 한 바이트가 빠졌을 때도 마찬가지입니다 |
| `original_first` | 원본은 맨 앞에 그대로 있습니다. 그래서 이 도구가 없어도 꺼낼 수 있습니다 |
| `unharmed` | 망가지지 않았다면 파일은 자기 보호본에 들어맞습니다 |

바이트가 빠지거나 끼어든 뒤에는 다른 파일까지 들어맞을 수도 있습니다. 다만 그러려면 `protect`가 함께 넣어 두는 체크섬까지 우연히 맞아야 합니다. 이런 파일이 길이를 맞추지 않고도 들어맞으면 원본 대신 그 파일이 나옵니다. 길이를 맞춰야만 들어맞으면 `restore`는 복구를 거부하거나 원본을 돌려줍니다.

증명은 빌드할 때마다 검사하니 읽지 않아도 됩니다. 무엇을 약속하는지 알려면 아래를 읽으면 됩니다. 모두 370줄쯤입니다. 시스템 호출에 관한 용어는 [Rattle이 정의한 것](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/library/std/specs/System/Io.antt)입니다.

- [protect](protect/src/main.rt)와 [restore](restore/src/main.rt)의 코드 위에 있는 몇 줄, 그리고 거기 나오는 [`Exits`와 `OnCourse`의 뜻](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/examples/zlib/cli/specs/Filter.antt)
- 파일 형식을 정의한 [Format.antt](healfile/specs/Format.antt), 복구용 바이트를 정의한 [Code.antt](coilmend/specs/Code.antt)와 [Field.antt](coilmend/specs/Field.antt), 그리고 [Mend.antt](coilmend/specs/Mend.antt)의 `differences`와 [Bytes.antt](coilmend/specs/Bytes.antt)의 `AreBytes`
- 여섯 가지 정리의 내용이 적힌 [Promises.antt](healfile/proofs/Promises.antt)

[변경할 때마다 GitHub가 전부 빌드합니다](https://github.com/WEB-0/healfile/actions). 파일을 망가뜨려 가며 [두 프로그램을 실제로 돌려](ci/damage.py) 보고, 코드에 [일부러 실수를 심어서](ci/mistakes.py) 증명 검사에서 걸리는지 확인하고, 여섯 가지 정리의 내용이 [전과 달라지지 않았는지](ci/format.sh)도 확인합니다.

### 그래도 믿어야 하는 것

- Rattle의 증명 검사기, 그리고 프로세서와 리눅스를 나타낸 모델. [무엇이 잘못될 수 있는지](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md)는 Rattle 저자들이 정리해 두었습니다.
- 이 모든 걸 검사하고 빌드하는 컴파일러. 공식 배포본이 없어서, [복구 코드를 만든 coilmend 저자들](#출처와-라이선스)이 빌드한 [이 파일](ci/toolchain.env)을 쓰고, 해시를 확인합니다. 정리들은 이 컴파일러 없이도 [한 번 더 검사](ci/format.sh)합니다.
- 이 모든 걸 돌리는 Bazel과 GitHub의 컴퓨터. 내려받는 파일도 거기서 만듭니다.

## 한계

- 릴리스 0.1.0은 제자리에서 값이 바뀐 바이트만 고칩니다. 바이트가 빠지거나 끼어들면 그 뒤가 전부 밀리기 때문에 고칠 수 없습니다. 이 저장소의 코드는 한 곳에서 바이트가 3%까지 빠지거나 끼어든 파일도 되살릴 수 있습니다. 이 기능은 다음 릴리스에 들어갑니다. 지금 쓰려면 [직접 빌드할 때](#내려받은-파일-확인하기-직접-빌드하기) `--branch v0.1.0`을 빼거나, 이 저장소의 [heal.py](python/heal.py)를 쓰세요. `heal.py`는 증명된 프로그램이 아닙니다.
- 여러 곳에서 바이트가 빠지거나 끼어들면 이 저장소의 코드도 대부분 되살리지 못합니다.
- 바이트가 빠지거나 끼어든 파일을 되살리려면 이 저장소의 코드는 수많은 위치를 하나씩 맞춰 봐야 해서 보통 때보다 오래 걸립니다. 누군가 일부러 몇 시간이 걸리는 파일을 만들 수도 있습니다.
- 디스크가 통째로 고장 나면 소용없습니다. 그럴 땐 다른 디스크의 복사본이 필요합니다.
- 작은 파일은 14%보다 많이 커져서 최소 255바이트가 됩니다. 파일이 약 57KB보다 작으면, 4KB 블록 하나가 통째로 망가졌을 때 복구를 보장하지 못합니다. 블록 하나가 통째로 빠졌을 때는 이 저장소의 코드만 되살릴 수 있고, 그것도 파일이 약 114KB 이상일 때만 보장합니다.
- 여러 곳이 망가졌을 때의 한도는 전체의 6%가 아니라 묶음마다 16바이트입니다.
- 한도를 넘게 망가진 데이터가 우연히 다른 파일의 보호본과 비슷해질 수 있습니다. `restore`가 체크섬으로 걸러 내지만, 약 43억 번에 한 번은 체크섬까지 우연히 맞습니다. 그러면 엉뚱한 파일이 나오는데 종료 코드는 0입니다. 길이까지 달라졌으면 이 저장소의 코드는 후보를 여러 개, 많으면 20개쯤 체크섬으로 걸러야 할 수도 있습니다. 그래도 엉뚱한 파일이 나올 확률은 1억분의 1이 되지 않습니다. 이 숫자들은 증명한 것이 아니라 계산하고 시험해 본 값입니다.
- 망가진 파일에 예전 보호본의 내용이 많이 섞여 있으면 예전 버전이 나올 수 있습니다. 예전 보호본 위에 새 버전을 쓰다가 중간에 멈춘 경우가 그렇습니다. 예전 버전의 체크섬도 맞는 값이라서 종료 코드는 0입니다.
- 누군가 일부러 파일을 바꿔 놓은 것도 체크섬으로는 알 수 없습니다. 원본의 해시를 다른 곳에 적어 두고 되살린 파일의 해시와 비교하면, 방금 말한 세 경우를 모두 알아낼 수 있습니다.
- 파일 크기의 몇 배만큼 메모리가 필요합니다.

## 출처와 라이선스

255바이트 묶음에서 틀린 바이트를 16개까지 고칠 수 있다는 가장 어려운 정리와 그 일을 하는 코드는 [coilmend](https://github.com/iluebbe/coilmend) 저자들의 것입니다. 이 라이브러리는 [coilmend](coilmend) 폴더에 들어 있고, 자세한 내용은 [NOTICE](NOTICE)에 있습니다.

[OpenAI Codex](https://github.com/codex)는 [웹 데모](https://web-0.github.io/healfile/?lang=ko)를 테스트하고, 파일 36개로 자바스크립트 버전과 Rattle 프로그램의 보호 및 복구 결과를 비교했습니다.

[Apache License 2.0](LICENSE)
