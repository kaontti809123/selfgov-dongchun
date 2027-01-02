# CLAUDE.md — 동춘1동 프로그램 시간표

이 저장소에서 작업할 때 먼저 읽는 안내서. 사용자와는 **한국어**로 대화한다.

## 무엇을 하는 사이트인가

- 연수구청 평생학습 사이트(`https://www.yeonsu.go.kr/edu/sub/apply.asp?team_idx=24`)에 올라온 **동춘1동 주민자치센터** 강좌를 매일 자동 수집해서 요일×시간 시간표로 보여주는 **관리자용** 웹앱(PWA).
- 사용자는 주민자치 관리자 2~3명. 휴대폰과 PC에서 매일 확인한다.
- 주요 기능: 시간표(하루/주간), 프로그램 목록·상세, 대시보드(연수구 15개 동 비교), 수강생 현황(분기별 65세 이상·감면자), 공강 제안, 변경 기록, 설정, 회의용 A4 인쇄.
- 검색 노출 안 함 (`noindex, nofollow`).

## 기술 스택

- **프론트엔드**: 빌드 도구 없는 순수 HTML + CSS + JavaScript(ES 모듈). 프레임워크·번들러·npm 없음.
  - `index.html` 하나에 뼈대, `app.js`가 모든 화면을 문자열 템플릿으로 그린다.
  - 서체 Pretendard(jsDelivr CDN).
- **Firebase** (CDN 10.12.2, `app.js` 상단에서 import)
  - Auth: 관리자 **공용 계정 하나**(`ADMIN_EMAIL`). 화면에서는 비밀번호만 입력. 첫 로그인 때 `INITIAL_PW_HASH`(SHA-256)와 맞으면 계정을 만든다. 비밀번호는 설정 화면에서 변경.
  - Firestore: `proposals`(공강 제안), `stats`(분기별 수강생 현황, 인원 수만) 두 컬렉션. 규칙은 `firestore.rules`(로그인한 사람만 읽기·쓰기). 규칙이 막혀 있으면 자동으로 `localStorage`에 저장하는 "이 기기에만" 모드로 바뀐다 (`S.propMode = "local"`).
- **수집기**: Python 3 (`requests`, `beautifulsoup4`). `scraper/scrape.py`.
- **자동화·배포**: GitHub Actions `.github/workflows/sync.yml`(매일 동춘1동), `analyze.yml`(매주 전체 동)이 수집 결과를 `data/`에 커밋한다. 사이트는 이 저장소를 정적 호스팅으로 서비스한다.
- **PWA**: `manifest.webmanifest`, `sw.js`(서비스 워커), `icons/`.

## 폴더 구조

| 경로 | 역할 |
| --- | --- |
| `index.html` | 로그인 화면, 앱 뼈대(사이드 메뉴(휴대폰은 서랍)·상단 바·각 view 섹션), 상세 시트, 토스트, 인쇄 영역 |
| `app.js` | 앱 전체 로직 (약 1,500줄, 아래 "app.js 구성" 참고) |
| `app.css` | 전체 스타일. 디자인 기준은 `DESIGN.md` |
| `DESIGN.md` | 디자인 시스템 문서 (색·글자·모양·움직임·화면 구성) |
| `README.md` | 운영자용 짧은 안내 (재수집, 실패 시 대처) |
| `sw.js` | 서비스 워커. 앱 셸 캐시, 데이터·JS·CSS·HTML은 네트워크 우선 |
| `manifest.webmanifest` | PWA 설정 |
| `firestore.rules` | Firestore 보안 규칙. main에 바뀌면 `.github/workflows/rules.yml`이 자동 배포 (Secrets `FIREBASE_SERVICE_ACCOUNT` 필요, 없으면 콘솔에 직접 붙여 넣기) |
| `firebase.json` | 규칙 배포용 Firebase 설정 |
| `scraper/scrape.py` | 강좌 수집기. 기본은 동춘1동, `--all`이면 연수구 전체 동 |
| `data/programs.json` | 현재 동춘1동 강좌 (`updated_at`, `source`, `dong`, `count`, `programs[]`) |
| `data/removed.json` | 최근 120일 안에 사라진(폐지) 강좌 |
| `data/changes.json` | 날짜별 신규·변경·폐지 기록 (최근 것부터) |
| `data/all/programs.json` | 연수구 전체 동 최근 약 2기수(200일) 강좌. 대시보드용, 약 1MB |
| `stats.js` | 수강생 현황 집계(순수 함수). 연수구청 '수강생 전체' 엑셀(실제로는 HTML 표 .xls)을 강좌별 인원 수로 바꾼다 |
| `data/stats.json` | 처음 넣어 둔 분기 현황 집계 (인원 수만). 이후 분기는 사이트에서 올려 Firestore `stats/{2026-Q4}`에 저장 |
| `data/debug/` | 파싱 확인용 원문 (`list_page1.html`, `sample_details.json`) |
| `icons/` | 파비콘, 앱 아이콘, maskable 아이콘 |
| `.github/workflows/` | `sync.yml`(매일 수집, 실패 시 낮 12시 재시도), `analyze.yml`(매주 월요일 전체 동 수집) |
| `.claude/settings.json`, `.impeccable/config.json` | Claude Code 플러그인 설정, impeccable 디자인 검사 제외 설정 |

`data/` 아래 JSON은 **수집기가 만드는 결과물**이다(`data/stats.json`만 예외로 처음 한 번 넣어 둔 집계). 손으로 고치지 않는다.

### 강좌 데이터 모양 (`programs[]` 한 항목)

`id`, `title`, `status`(예: 접수중/신청마감/폐강), `target`, `term`(예: "2026년 4기"), `fee`, `fee_text`, `counts.online|visit.{applied,capacity}`, `applied`, `capacity`, `apply_start/end`, `edu_start/end`, `edu_period_text`, `slots[{day:"금", start:"10:00", end:"11:50"}]`, `sessions`, `place`, `institution`, `phone`, `instructor`, `limit_method`, `description`, `etc_info`.

## 실행 방법

### 사이트 로컬 실행

빌드가 없으므로 폴더를 정적 서버로 띄우면 된다 (ES 모듈·서비스 워커 때문에 `file://`로는 안 됨).

```bash
python3 -m http.server 8000
# http://localhost:8000 접속 → 관리자 비밀번호로 로그인
```

로그인·제안 저장은 실제 Firebase 프로젝트(`selfgov-dongchun`)에 연결된다.

### 수집기 실행

```bash
pip install requests beautifulsoup4
python scraper/scrape.py        # 동춘1동 → data/programs.json, removed.json, changes.json, debug/
python scraper/scrape.py --all  # 연수구 전체 동 → data/all/programs.json (오래 걸림)
```

- 요청 사이 1.2초 쉰다(`DELAY`). 구청 서버 배려이니 줄이지 않는다.
- 자동 실행: 매일 새벽 3시(KST) 동춘1동(그날 성공 기록이 없으면 낮 12시에 한 번 더), 매주 월요일 새벽 전체 동. GitHub → Actions → "동춘1동 강좌 동기화" → Run workflow로 바로 수집.
- 실패 시 `data/debug/`의 원문으로 사이트 구조 변경 여부를 확인한다.

## app.js 구성

- **설정**: `firebaseConfig`, `ADMIN_EMAIL`, `INITIAL_PW_HASH`
- **상태**: 전역 객체 `S` (`programs`, `removed`, `changes`, `proposals`, `propMode`, `ui`, `hours`). 대시보드 데이터는 `D`(탭을 열 때 `data/all/programs.json`을 늦게 불러옴), 수강생 현황은 `SV`(`data/stats.json` + Firestore `stats`).
- **상수**: `DAYS`(월~일), `CATS`(강좌 이름 정규식으로 분류: 운동·예술·어학·디지털·음악·기타), `TABS`(tt, list, dash, stats, propose, log, settings), `STATE_NAME`
- **도우미**: `$`, `esc`(HTML 이스케이프), `toMin`/`hm`(시각↔분), `won`, `catOf`, `isCancelled`, `state(p)`(open/full/closed/gone/cancel)
- **화면 함수**: `renderTT`(시간표, `dayView`/`weekView`), `renderList`, `renderDash`, `renderStats`(집계는 `stats.js`의 `aggregate`), `renderPropose`, `renderLog`, `renderSettings`, `detailHTML`, `openSheet`/`closeSheet`, `openPropForm`, `buildPrint`
- **흐름**: `onAuthStateChanged` → `loadData()` → `subscribeProposals()` → `go(탭)`. 탭은 `location.hash`(`#tt`, `#list` …)로 바뀐다. 상세는 `history.pushState`로 열고 뒤로가기로 닫는다.
- 사용자 설정은 `localStorage`(`theme`, `ttMode`, `showGone`, `hours`, 로컬 제안 `proposals`).

## 작업 규칙

- **수강생 현황은 개인정보를 남기지 않는다.** 엑셀은 브라우저에서만 읽고, 저장·커밋하는 건 강좌별·전체 인원 수뿐. 원본 엑셀을 저장소에 넣지 않는다. 65세 이상 = (분기 연도 − 65)년생 이하, 상태에 취소·대기·반려가 들어간 행은 제외.
- **캐시 버전은 세 곳을 함께 올린다.** `app.js`·`app.css`를 고치면 `index.html`의 `?v=18` 두 군데와 `sw.js`의 `VERSION = "v18"`를 같은 숫자로 올린다. 안 그러면 관리자 휴대폰에 옛 화면이 남는다.
- 빌드 도구·프레임워크·npm 의존성을 들이지 않는다. 외부 라이브러리는 CDN ES 모듈로만.
- 화면에 넣는 문자열은 반드시 `esc()`로 이스케이프한다 (강좌 정보는 외부 사이트에서 온 값).
- 화면 글·주석은 한국어, 관리자에게 말하듯 부드러운 존댓말("~해요").
- 폐강 여부는 연수구청 표기(상태·강좌 이름의 "폐강")만 따른다. 임의로 추정하지 않는다.
- 수집기는 HTML 클래스명 대신 **라벨 글자**(신청현황, 교육기간 등)로 값을 찾는다. 이 방식을 유지한다.
- 접근성: 누르는 요소 44px 이상, `aria-*`·포커스 트랩·`prefers-reduced-motion` 처리를 유지한다.
- Firebase 웹 설정값(`apiKey` 등)은 공개돼도 되는 값이지만, 비밀번호 평문은 코드에 두지 않는다 (해시만).

## 디자인 시스템 (요약 — 자세한 건 `DESIGN.md`, v16 개편 · v17 대시보드)

**원칙**: 시간표가 주인공 · 글자는 자르지 않기(줄바꿈 우선) · 모든 메뉴 하나의 체계(선택은 블루 채움 알약) · 손가락 기준(44px) · 디자인 개편 때 기능은 바꾸지 않기.

**팔레트(레퍼런스)**: Blue `#455DDC` · Red `#F73463` · Purple `#9646EF` · Orange `#FF862E` · Green `#43D1A7`, 슬레이트 `#222631` `#2F374C` `#727C94` `#A0A9C0`. 다크 슬레이트 카드형이 기준, 라이트도 같은 구조.

- 토큰: `--bg` `--surface` `--surface-2` `--surface-3` `--line` `--ink` `--sub` `--muted` `--brand`(블루) `--lime`(이름은 옛것, 제안 = 그린) `--hot`. 분야 색 `--c-sport|art|study|digital|music|etc` → `.cat-*`가 `--cc`로 넘김.
- 시간표 블록: `--surface-2` 면 + 왼쪽 3px 분야 막대. 마감은 회색 막대·흐린 제목, 제안은 그린 점선. 블록 높이로 제목 줄 수(`--lines`)를 계산하고, 겹친 블록은 `.narrow`.
- 반경 `--r-s` 8 / `--r-m` 12 / `--r-l` 18 / 알약 999.
- **반응형**: 900px 미만은 상단 고정 바 + 메뉴 버튼 → 왼쪽 서랍(`#rail`, `.app.nav-open`, `setNav()`), 하단 탭바 없음, 필터는 접기(`#filterMore`). 900px 이상은 왼쪽 사이드 메뉴(접기 가능), 1시간 72px. 1100px 이상 목록+상세 2단.
- **대시보드(v17)**: 패널 위 짧은 색 막대(`--pc`), 넓은 화면 2단, 막대 색은 분야 색·신청층 색(`SEG_COLOR`)·동별은 회색+동춘1동만 블루. 패널 폭 560px 이하면 컨테이너 쿼리로 쌓는다.
- **인쇄**: A4 흰 바탕 (화면 디자인과 별개).
