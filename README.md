# jjc-app

장유중앙교회 웹앱을 휴대폰 홈 화면에 앱처럼(주소창 없이) 설치하기 위한 겉 앱입니다.

| 폴더 | 앱 | 설치 주소 |
|---|---|---|
| `board/` | 사역 메인 보드 | https://jangyu-church.github.io/jjc-app/board/ |
| `word/` | 말씀 자료실 | https://jangyu-church.github.io/jjc-app/word/ |
| `jubo/` | 모바일 주보 (교인용) | https://jangyu-church.github.io/jjc-app/jubo/ |
| `jubo-new/` | 새 주보앱을 시험하던 주소. 열면 `jubo/`로 넘어감 | https://jangyu-church.github.io/jjc-app/jubo-new/ |
| `jubo-edit/` | 주보 제작 (담임목사·부목사·행정간사) | https://jangyu-church.github.io/jjc-app/jubo-edit/ |
| `smart/` | 스마트목회 (교회 일정 공유) | https://jangyu-church.github.io/jjc-app/smart/ |
| `check/` | 목회 일정 점검판 | https://jangyu-church.github.io/jjc-app/check/ |
| `newfamily/` | 새가족 정착 관리 | https://jangyu-church.github.io/jjc-app/newfamily/ |
| `pyeonseong/` | 목장 편성 | https://jangyu-church.github.io/jjc-app/pyeonseong/ |
| `mokjang/` | 목장관리 교역자 화면 (비밀번호) | https://jangyu-church.github.io/jjc-app/mokjang/ |
| `mokja/` | 목자 앱 (목장 관리) | 목장마다 다른 링크: `…/jjc-app/mokja/?k=목장열쇠` (열쇠는 교회에서 따로 전달) |
| `plan2027/` | 2027년 목회계획서 (교인용, 앱 전체가 이 폴더에 있음) | https://jangyu-church.github.io/jjc-app/plan2027/ |
| `gyoin/` | 교인앱 (QR 출석 · 앱 모음) — 껍데기가 아니라 앱 전체가 이 폴더에 있음. 안내는 `gyoin/GUIDE.md` | https://jangyu-church.github.io/jjc-app/gyoin/ |

각 폴더는 실제 앱(구글 앱스 스크립트 웹 앱)을 화면 가득 담아 보여 줍니다. 실제 앱 주소와 자료는 그대로입니다.

## 말씀 자료실 (`word/`)
화면 전체가 `word/index.html` 한 파일에 들어 있고, 앱스 스크립트는 자료만 넘깁니다. 화면을 고칠 때는 이 파일만 고치면 됩니다.

| 파일 | 하는 일 |
|---|---|
| `word/index.html` | 화면과 동작. 저장본으로 바로 그린 뒤, 앱스 스크립트 목록으로 최신을 맞춥니다 |
| `word-data/weeks.json` | 자료 목록 저장본. 자동으로 채워지므로 손대지 않습니다 |
| `tools/word-snapshot.mjs`, `.github/workflows/word-data.yml` | 한 시간마다 목록을 받아 위 파일에 저장 |
| `말씀자료실/Code.gs` | 앱스 스크립트 원본. 버전 5부터 목록·자료·올리기를 JSON으로 주고받습니다. 버전 4가 배포되어 있는 동안에도 화면은 열리고, 올리기는 예전 화면으로 넘어갑니다 |
| `말씀자료실/Index.html` | 예전 화면. 앱스 스크립트 주소를 직접 연 경우에만 쓰입니다 |


## 2027년 목회계획서 (`plan2027/`)
책자 최종본을 폰과 PC에서 보기 좋게 옮긴 것입니다. 앱스 스크립트나 시트를 쓰지 않습니다.

| 파일 | 하는 일 |
|---|---|
| `plan2027/data.js` | 내용 전부 (일정·기도 순서·위원회·신도회·목장). **글을 고칠 때는 이 파일만** 고치면 됩니다 |
| `plan2027/app.js`, `app.css` | 화면과 찾기·달력·설정 |
| `plan2027/scene.js`, `img/` | 표지(종이를 오려 낸 2027, 앞의 0은 교회 로고)와 봉투 여는 장면 |
| `plan2027/img/lamp`, `sky`, `forest`, `sunset` | 고르는 테마(등불·하늘·숲·노을)의 봉투 그림. 교회색(기본)은 `img/` 바로 아래. 색은 `app.js`의 `HUE`와 `app.css`의 `data-color` |

- 고쳐 올릴 때는 `index.html`의 `?v=` 숫자와 `sw.js`의 `NAME`·`?v=` 숫자를 함께 올립니다.
- 주소가 공개되어 있으므로 **교인 전화번호는 넣지 않습니다.**

## 홈 화면 설치 막대 (모든 앱 공통)
모든 겉 앱은 `shared/install.js`를 불러, 처음 열면 아래쪽에 ‘앱으로 설치하기’ 막대를 보여 줍니다.
- 안드로이드 크롬: **설치하기** 한 번으로 설치
- 삼성 인터넷·아이폰 사파리·Edge: 기기에 맞는 설치 방법 안내 창
- 카카오톡 안: ‘인터넷 앱으로 열기’ 단추
- ✕를 누르면 3일 동안 쉬고, 이미 설치해서 연 경우에는 나오지 않음
- 앱 화면(iframe) 안에서 `window.top.postMessage({jjc:'install'},'*')`를 보내면 설치 안내를 다시 엽니다.

새 앱을 추가할 때는 다른 폴더를 복사해 `index.html`의 앱 주소·이름·색과 `manifest.webmanifest`, `icons/`만 바꾸면 됩니다.

## 새 주보앱 (`jubo/`)
다른 겉 앱과 달리 화면 전체가 `jubo/index.html` 한 파일에 들어 있습니다. 주보 제작앱(`jubo-edit/`)도 화면 전체가 `jubo-edit/index.html` 한 파일에 들어 있고, 두 앱 모두 Apps Script의 「주보연결」(`jubo/apps-script/주보연결.gs`)로 서버와 이야기합니다.

| 파일 | 하는 일 |
|---|---|
| `jubo/index.html` | 화면과 동작. 색은 교인앱(`gyoin/app.css`)과 같은 값이고, 글자 크기·밝기·색 설정도 교인앱과 함께 씁니다. 폰에서 예배 탭을 올리면 영상 단추 줄과 1부·2부·오후·수요 탭은 남고, 설정 → 위로 올릴 때 → 「화면 넓게」를 고르면 영상 단추 줄까지 올라가고 예배 탭만 남습니다(폰에만 있는 설정, 주보앱에만 저장 `jubo3.wide`) |
| `jubo-data/` | 공개된 주보의 저장본. 자동으로 채워지므로 손대지 않습니다 |
| `tools/jubo-snapshot.mjs` | 구글 서버에서 주보를 받아 `jubo-data/`에 저장. 예물 명단·감사 제목·비밀번호는 저장하지 않습니다 |
| `.github/workflows/jubo-data.yml` | 위 일을 30분마다(주일 오전 6시~오후 3시는 10분마다) 실행 |
| `jubo/apps-script/주보연결.gs` | 구글 서버에 한 번 붙여 넣는 코드. 넣으면 고친 내용이 바로 보이고 예물 명단이 새 앱 안에서 열립니다 목회일정 앱을 읽어(읽기만 함) 주일 이름, 오후 추가 순서, 연합예배, 다음 주 순서, 광고를 채웁니다. 공개하기 전까지는 목회일정에서 바뀐 것을 따라가고, 주보에서 직접 고친 칸은 그대로 둡니다. 문구에 적힌 날짜가 아직 안 지난 광고는 「동정」을 포함해 어느 분류든 다음 주보에도 이어 싣습니다. 목회일정 시트의 아이디(`PLAN_ID_`)는 이 저장소에 적지 않고 Apps Script에만 적습니다 |
| `shared/church/` | 교회 그림 (휴대폰용으로 줄인 것, 카카오톡 미리보기용) |

**예전 주보앱**: 2026년 12월 27일에 새 앱으로 바꿨습니다. 예전 파일은 저장 기록 `2e16f53`의 `jubo/`에 그대로 있어, 되돌리려면 그 폴더를 꺼내 덮어쓰면 됩니다.
