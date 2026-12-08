# 동춘1동 주민자치 프로그램 시간표

연수구청 평생학습 사이트(https://www.yeonsu.go.kr/edu/sub/apply.asp?team_idx=24)에 올라온
**동춘1동 주민자치센터** 강좌를 매일 자동으로 가져와 요일×시간 시간표로 보여주는 관리자용 사이트입니다.

## 구성
| 파일 | 역할 |
| --- | --- |
| `index.html` | 시간표 · 프로그램 목록 · 변경 기록 화면 |
| `scraper/scrape.py` | 연수구청 사이트에서 동춘1동 강좌 수집 |
| `.github/workflows/sync.yml` | 매일 새벽 3시(한국시간) 자동 수집, 실패하면 낮 12시에 한 번 더 |
| `data/programs.json` | 현재 강좌 데이터 |
| `data/removed.json` | 최근 120일 안에 사라진(폐지) 강좌 |
| `data/changes.json` | 날짜별 신규·변경·폐지 기록 |
| `.github/workflows/analyze.yml` | 매주 월요일 새벽 연수구 15개 동 강좌 수집 (대시보드용) |
| `data/all/programs.json` | 연수구 전체 동 최근 약 2기수 강좌 (대시보드 분석용) |

## 바로 다시 수집하기
GitHub 저장소 → **Actions** 탭 → **동춘1동 강좌 동기화** → **Run workflow**

## 수집이 실패하면
Actions 실행 기록에 빨간 X가 뜨고 저장소 주인에게 메일이 갑니다.
`data/debug/sample_details.json`에 상세 페이지 원문 일부가 저장되니, 사이트 구조가 바뀌었는지 확인할 때 사용하세요.
