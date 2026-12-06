"""
연수구 평생학습(주민자치센터) 강좌 수집기 - 동춘1동 전용

하루 한 번 GitHub Actions에서 실행되어
  data/programs.json  : 현재 강좌 목록(시간표용)
  data/changes.json   : 신규/변경/폐지 기록(최근 것부터)
  data/debug/         : 파싱 확인용 원문 일부 (문제 생겼을 때 보정용)
을 만든다.

사이트 구조가 바뀌어도 최대한 버티도록, HTML 클래스명 대신
'라벨 글자'(신청현황, 교육기간 등)를 기준으로 값을 찾는다.
"""
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin, urlparse, parse_qs, urlencode

import requests
from bs4 import BeautifulSoup

BASE = "https://www.yeonsu.go.kr/edu/sub/apply.asp"
TEAM_IDX = "24"
TARGET_DONG = "동춘1동"
KST = timezone(timedelta(hours=9))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
DEBUG = os.path.join(DATA, "debug")

MAX_PAGES = 40            # 목록을 최대 몇 페이지까지 볼지
STOP_AFTER_OLD_PAGES = 3  # 지난 강좌만 있는 페이지가 연속 이만큼 나오면 멈춤
KEEP_ENDED_DAYS = 30      # 교육기간이 끝난 지 이 일수 이내면 목록에 남김
DELAY = 1.2               # 요청 간 간격(초) - 구청 서버 배려

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; dongchun-timetable/1.0; daily sync for Dongchun-1-dong resident committee)",
    "Accept-Language": "ko-KR,ko;q=0.9",
}

STOPS = {"목록", "TOP", "강좌소개문서", "강좌소개문서 받기", "강사 정보", "기타 정보", "강좌 정보", "입금정보", "취소환불규정"}
LABELS = [
    "교육대상", "기수", "수강료", "신청현황", "신청기간", "교육기간", "교육시간", "교육요일",
    "총수강일수", "교육기관", "교육장소", "찾아오시는길", "문의전화", "강좌소개",
    "강사명", "강사소개", "인원제한방법", "준비물", "교재", "접수방법", "결제방법", "환불", "기타",
]

session = requests.Session()
session.headers.update(HEADERS)


def now_kst():
    return datetime.now(KST)


def get(url, params=None):
    for attempt in range(3):
        try:
            r = session.get(url, params=params, timeout=30)
            r.raise_for_status()
            # 구청 사이트는 EUC-KR인 경우가 많다
            if not r.encoding or r.encoding.lower() in ("iso-8859-1", "ascii"):
                r.encoding = r.apparent_encoding or "euc-kr"
            time.sleep(DELAY)
            return r.text
        except requests.RequestException as e:
            print(f"  요청 실패({attempt + 1}/3): {e}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"요청 실패: {url} {params}")


def clean(s):
    return re.sub(r"\s+", " ", s or "").strip()


def text_lines(soup):
    for t in soup(["script", "style", "noscript"]):
        t.decompose()
    lines = [clean(x) for x in soup.get_text("\n").split("\n")]
    return [x for x in lines if x]


# ---------------------------------------------------------------- 목록

def find_dong_filter(soup):
    """목록 페이지의 <select>에서 '동춘1동' 옵션을 찾아 (name, value) 반환"""
    for sel in soup.find_all("select"):
        for opt in sel.find_all("option"):
            if clean(opt.get_text()) == TARGET_DONG and sel.get("name"):
                return sel["name"], opt.get("value", "")
    return None, None


def parse_list(html):
    soup = BeautifulSoup(html, "html.parser")
    items = []
    seen = set()
    for a in soup.find_all("a", href=True):
        href = a["href"]
        if "lec_idx=" not in href:
            continue
        q = parse_qs(urlparse(href).query)
        idx = (q.get("lec_idx") or [""])[0]
        if not idx or idx in seen:
            continue
        seen.add(idx)
        # 링크 글자 + 링크를 감싼 줄(li/tr) 글자를 함께 본다
        box = a.find_parent(["li", "tr", "div"]) or a
        txt = clean(box.get_text(" "))
        items.append({"id": idx, "list_text": txt, "url": urljoin(BASE, href)})
    return soup, items


def list_period_end(txt):
    """목록 줄 글자에서 교육기간 끝 날짜 추정 (예: 교육기간 10.1~12.31)"""
    m = re.search(r"교육기간\s*[:：]?\s*(?:(\d{4})\.)?(\d{1,2})\.(\d{1,2})\s*~\s*(?:(\d{4})\.)?(\d{1,2})\.(\d{1,2})", txt)
    if not m:
        return None
    y1 = m.group(1)
    y2 = m.group(4) or y1
    m2, d2 = int(m.group(5)), int(m.group(6))
    year = int(y2) if y2 else None
    if year is None:
        # 연도가 없으면 신청기간의 연도를 빌려온다
        ym = re.search(r"(20\d{2})\.\d{1,2}\.\d{1,2}", txt)
        year = int(ym.group(1)) if ym else now_kst().year
        m1 = int(m.group(2))
        if m2 < m1:
            year += 1
    try:
        return datetime(year, m2, d2, tzinfo=KST)
    except ValueError:
        return None


def collect_list_for(team_idx, keep_days, dong_name=""):
    """한 동의 목록을 최신부터 넘기며, 교육이 keep_days 안에 끝났거나 진행/예정인 강좌를 모은다"""
    cutoff = now_kst() - timedelta(days=keep_days)
    found, old_streak = {}, 0
    for page in range(1, MAX_PAGES + 1):
        html = get(BASE, {"team_idx": team_idx, "gotopage": page})
        _, items = parse_list(html)
        if not items:
            break
        has_recent = False
        for it in items:
            end = list_period_end(it["list_text"])
            if end is None or end >= cutoff:
                has_recent = True
                it["dong"] = dong_name
                found[it["id"]] = it
        old_streak = 0 if has_recent else old_streak + 1
        if old_streak >= STOP_AFTER_OLD_PAGES:
            break
    return list(found.values())


def collect_list():
    first_html = get(BASE, {"team_idx": TEAM_IDX})
    os.makedirs(DEBUG, exist_ok=True)
    with open(os.path.join(DEBUG, "list_page1.html"), "w", encoding="utf-8") as f:
        f.write(first_html)
    soup, _ = parse_list(first_html)
    fname, fval = find_dong_filter(soup)
    base_params = {"team_idx": TEAM_IDX}
    if fname:
        base_params[fname] = fval
        print(f"동 필터 발견: {fname}={fval}")
    else:
        print("동 필터를 못 찾음 - 교육기관 글자로 거른다")

    cutoff = now_kst() - timedelta(days=KEEP_ENDED_DAYS)
    found = {}
    old_streak = 0
    for page in range(1, MAX_PAGES + 1):
        params = dict(base_params, gotopage=page)
        html = get(BASE, params)
        _, items = parse_list(html)
        if not items:
            print(f"{page}페이지: 강좌 없음 - 종료")
            break
        page_has_current = False
        for it in items:
            if TARGET_DONG not in it["list_text"] and not fname:
                continue
            end = list_period_end(it["list_text"])
            if end is None or end >= cutoff:
                page_has_current = True
                found[it["id"]] = it
        print(f"{page}페이지: {len(items)}개 중 진행/예정 {sum(1 for i in items if i['id'] in found)}개")
        old_streak = 0 if page_has_current else old_streak + 1
        if old_streak >= STOP_AFTER_OLD_PAGES:
            print("지난 강좌만 이어져서 목록 수집 종료")
            break
    return list(found.values())


# ---------------------------------------------------------------- 상세

DAY_CHARS = "월화수목금토일"


def label_values(lines):
    """'라벨' 줄 다음에 오는 값들을 다음 라벨 전까지 모은다"""
    out = {}
    i = 0
    while i < len(lines):
        line = lines[i]
        hit = None
        for lb in LABELS:
            if line == lb or line.startswith(lb + " ") or line.startswith(lb + ":") or line.startswith(lb + "："):
                hit = lb
                break
        if hit:
            rest = clean(line[len(hit):].lstrip(":： "))
            vals = [rest] if rest else []
            j = i + 1
            while j < len(lines) and lines[j] not in STOPS and not any(lines[j] == lb or lines[j].startswith(lb + " ") for lb in LABELS):
                vals.append(lines[j])
                j += 1
                if hit not in ("강좌소개", "강사소개", "기타", "환불", "신청현황", "교육기간") and len(vals) >= 3:
                    break
            out.setdefault(hit, " ".join(vals).strip())
            i = j
        else:
            i += 1
    return out


def parse_schedule(text):
    """'월,수 15:10~16:00' 같은 요일·시간 묶음을 모두 찾는다"""
    slots = []
    pat = re.compile(
        r"((?:[" + DAY_CHARS + r"])(?:\s*[,·/、\s]\s*[" + DAY_CHARS + r"])*)\s*(?:요일)?\s*[\(\[]?\s*"
        r"(\d{1,2})\s*[:시]\s*(\d{2})?\s*분?\s*[~\-–]\s*(\d{1,2})\s*[:시]\s*(\d{2})?"
    )
    for m in pat.finditer(text):
        days = [c for c in m.group(1) if c in DAY_CHARS]
        sh, sm = int(m.group(2)), int(m.group(3) or 0)
        eh, em = int(m.group(4)), int(m.group(5) or 0)
        if not days or sh > 23 or eh > 24:
            continue
        for d in days:
            slot = {"day": d, "start": f"{sh:02d}:{sm:02d}", "end": f"{eh:02d}:{em:02d}"}
            if slot not in slots:
                slots.append(slot)
    return slots


def parse_status(text):
    for s in ["방문접수중", "온라인접수중", "접수중", "신청중", "접수예정", "신청예정", "신청마감", "접수마감", "마감", "폐강", "교육중", "교육종료", "종료"]:
        if s in text:
            return s
    return ""


def parse_counts(text):
    """신청현황: 온라인 [ 15 / 15 ] 방문 [ 11 / 15 ]"""
    res = {}
    for name, key in (("인터넷", "online"), ("온라인", "online"), ("방문", "visit")):
        if key in res:
            continue
        m = re.search(name + r"\D{0,10}?\[\s*(\d+)\s*/\s*(\d+)\s*\]", text)
        if m:
            res[key] = {"applied": int(m.group(1)), "capacity": int(m.group(2))}
    if not res:
        m = re.search(r"\[\s*(\d+)\s*/\s*(\d+)\s*\]", text)
        if m:
            res["total"] = {"applied": int(m.group(1)), "capacity": int(m.group(2))}
    applied = sum(v["applied"] for v in res.values())
    capacity = sum(v["capacity"] for v in res.values())
    return res, applied, capacity


def parse_fee(text):
    if "무료" in text:
        return 0
    m = re.search(r"([\d,]+)\s*원", text)
    return int(m.group(1).replace(",", "")) if m else None


def parse_dates(text):
    m = re.search(r"(20\d{2})\.(\d{1,2})\.(\d{1,2})[^~]*~\s*(?:(20\d{2})\.)?(\d{1,2})\.(\d{1,2})", text or "")
    if not m:
        return None, None
    y1 = int(m.group(1))
    y2 = int(m.group(4) or y1)
    return f"{y1}-{int(m.group(2)):02d}-{int(m.group(3)):02d}", f"{y2}-{int(m.group(5)):02d}-{int(m.group(6)):02d}"


def etc_info(lines):
    """'기타 정보' 아래(입금정보·결제방법·감면·기타·취소환불규정)를 줄 단위로 그대로 보관"""
    if "기타 정보" not in lines:
        return ""
    k = lines.index("기타 정보") + 1
    out = []
    for ln in lines[k:]:
        if ln in ("인원제한방법", "목록", "TOP") or ln.startswith("인원제한방법"):
            break
        out.append(ln)
    return "\n".join(out)[:5000]


def parse_detail(item):
    html = get(item["url"])
    soup = BeautifulSoup(html, "html.parser")
    lines = text_lines(soup)
    head_title, head_status = "", ""
    if "강좌 정보" in lines:
        k = lines.index("강좌 정보")
        list_title = clean(re.split(r"신청기간|교육기간", item["list_text"])[0])
        # '강좌 정보' 바로 위쪽 몇 줄에서 상태와 제목을 찾는다 (안내 문구는 건너뜀)
        for back in range(1, 8):
            if k - back < 0:
                break
            ln = lines[k - back]
            if not head_status and parse_status(ln) and len(ln) <= 10:
                head_status = ln
                continue
            if "새로고침" in ln or "도달" in ln or "남은" in ln or re.fullmatch(r"[\d:\s일시간분초]+", ln):
                continue
            if list_title and (ln.startswith(list_title[:6]) or list_title.startswith(ln[:6])):
                head_title = ln
                break
        if not head_title:
            head_title = list_title
        lines = lines[k + 1:]
    full = "\n".join(lines)
    lv = label_values(lines)

    # 제목: 상태 글자 근처의 큰 제목, 없으면 목록 링크 글자
    title = ""
    for tag in soup.find_all(["h3", "h4", "h2", "strong", "dt"]):
        t = clean(tag.get_text())
        if 4 <= len(t) <= 80 and t not in LABELS and "연수구" not in t and "메뉴" not in t:
            if any(k in item["list_text"] for k in t.split()[:1]):
                title = t
                break
    if head_title:
        title = head_title
    if not title:
        title = re.split(r"신청기간|교육기간", item["list_text"])[0].strip()

    sched_src = " ".join(filter(None, [lv.get("교육기간"), lv.get("교육시간"), lv.get("교육요일")]))
    slots = parse_schedule(sched_src) or parse_schedule(full)
    counts, applied, capacity = parse_counts(lv.get("신청현황", "") or full)
    edu_start, edu_end = parse_dates(lv.get("교육기간"))
    app_start, app_end = parse_dates(lv.get("신청기간"))
    sessions = re.search(r"(\d+)", lv.get("총수강일수", "")) or re.search(r"(\d+)\s*회", lv.get("교육기간", ""))

    prog = {
        "id": item["id"],
        "title": title,
        "status": head_status or parse_status(item["list_text"]),
        "target": lv.get("교육대상", ""),
        "term": lv.get("기수", ""),
        "fee": parse_fee(lv.get("수강료", "")),
        "fee_text": lv.get("수강료", ""),
        "counts": counts,
        "applied": applied,
        "capacity": capacity,
        "apply_start": app_start,
        "apply_end": app_end,
        "edu_start": edu_start,
        "edu_end": edu_end,
        "edu_period_text": lv.get("교육기간", ""),
        "slots": slots,
        "sessions": int(sessions.group(1)) if sessions else None,
        "place": lv.get("교육장소", ""),
        "institution": lv.get("교육기관", ""),
        "phone": lv.get("문의전화", ""),
        "instructor": lv.get("강사명", ""),
        "limit_method": lv.get("인원제한방법", ""),
        "description": lv.get("강좌소개", "")[:1500],
        "etc_info": etc_info(lines),
        "url": item["url"],
    }
    # 디버그용 원문 (처음 몇 개만)
    return prog, full


# ---------------------------------------------------------------- 비교·저장

WATCH = ["title", "status", "fee", "applied", "capacity", "slots", "place", "instructor", "edu_start", "edu_end"]


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def main():
    started = now_kst()
    prev = load_json(os.path.join(DATA, "programs.json"), {"programs": []})
    prev_map = {p["id"]: p for p in prev.get("programs", [])}

    items = collect_list()
    print(f"상세 수집 대상: {len(items)}개")
    if not items:
        raise SystemExit("강좌를 하나도 못 찾았어요. 사이트 접속이나 구조를 확인해야 해요.")

    programs, debug_dump = [], {}
    for n, it in enumerate(items, 1):
        try:
            p, full = parse_detail(it)
        except Exception as e:  # 하나 실패해도 나머지는 계속
            print(f"  상세 실패 {it['id']}: {e}", file=sys.stderr)
            if it["id"] in prev_map:
                programs.append(prev_map[it["id"]])
            continue
        if TARGET_DONG not in (p["institution"] + it["list_text"]):
            continue
        p["first_seen"] = prev_map.get(p["id"], {}).get("first_seen") or started.date().isoformat()
        programs.append(p)
        if len(debug_dump) < 3 or not p["slots"] or not p["capacity"]:
            debug_dump[p["id"]] = full[:4000]
        print(f"  [{n}/{len(items)}] {p['title']} | {p['slots']} | {p['applied']}/{p['capacity']}")

    # 변경 비교
    now_map = {p["id"]: p for p in programs}
    changes = []
    for pid, p in now_map.items():
        if pid not in prev_map:
            changes.append({"type": "신규", "id": pid, "title": p["title"]})
        else:
            diff = [k for k in WATCH if prev_map[pid].get(k) != p.get(k)]
            if diff:
                changes.append({"type": "변경", "id": pid, "title": p["title"], "fields": diff,
                                "before": {k: prev_map[pid].get(k) for k in diff},
                                "after": {k: p.get(k) for k in diff}})
    removed = []
    for pid, p in prev_map.items():
        if pid not in now_map:
            ended = p.get("edu_end") and p["edu_end"] < started.date().isoformat()
            if not ended:
                changes.append({"type": "폐지", "id": pid, "title": p["title"]})
                removed.append(dict(p, removed_on=started.date().isoformat()))

    # 폐지 강좌는 시간표에서 표시하려고 별도로 보관 (최근 120일)
    prev_removed = load_json(os.path.join(DATA, "removed.json"), [])
    keep_from = (started - timedelta(days=120)).date().isoformat()
    removed_all = [r for r in prev_removed if r.get("removed_on", "") >= keep_from and r["id"] not in now_map]
    removed_all = removed + [r for r in removed_all if r["id"] not in {x["id"] for x in removed}]

    programs.sort(key=lambda p: (p["slots"][0]["day"] if p["slots"] else "z", p["slots"][0]["start"] if p["slots"] else "", p["title"]))
    save_json(os.path.join(DATA, "programs.json"), {
        "updated_at": started.isoformat(timespec="seconds"),
        "source": BASE + "?team_idx=" + TEAM_IDX,
        "dong": TARGET_DONG,
        "count": len(programs),
        "programs": programs,
    })
    save_json(os.path.join(DATA, "removed.json"), removed_all)

    log = load_json(os.path.join(DATA, "changes.json"), [])
    if changes or not log:
        log.insert(0, {"date": started.isoformat(timespec="seconds"), "count": len(programs), "changes": changes})
    save_json(os.path.join(DATA, "changes.json"), log[:180])
    save_json(os.path.join(DEBUG, "sample_details.json"), debug_dump)

    print(f"완료: {len(programs)}개, 변경 {len(changes)}건")


ALL_KEEP_DAYS = 200   # 전체 동 분석: 최근 약 2기수
COMPACT = ["id", "dong", "title", "status", "target", "term", "fee", "applied", "capacity", "counts",
           "apply_start", "apply_end", "edu_start", "edu_end", "slots", "sessions", "place", "limit_method"]


def dong_options():
    soup = BeautifulSoup(get(BASE, {"team_idx": TEAM_IDX}), "html.parser")
    for sel in soup.find_all("select"):
        if sel.get("name") == "team_idx":
            return [(o.get("value"), clean(o.get_text())) for o in sel.find_all("option") if o.get("value")]
    return []


def main_all():
    """연수구 전체 동의 최근 강좌를 모아 data/all/programs.json 으로 저장 (대시보드 분석용)"""
    global DELAY
    DELAY = 0.9
    started = now_kst()
    today = started.date().isoformat()
    path = os.path.join(DATA, "all", "programs.json")
    prev = {p["id"]: p for p in load_json(path, {"programs": []}).get("programs", [])}
    dongs = dong_options()
    if not dongs:
        raise SystemExit("동 목록을 찾지 못했어요")
    out, fetched, reused = [], 0, 0
    for val, name in dongs:
        items = collect_list_for(val, ALL_KEEP_DAYS, name)
        print(f"{name}: {len(items)}개")
        for it in items:
            old = prev.get(it["id"])
            # 이미 끝난 강좌는 다시 받지 않는다
            if old and old.get("edu_end") and old["edu_end"] < today and old.get("capacity"):
                out.append(dict(old, dong=name)); reused += 1
                continue
            try:
                p, _ = parse_detail(it)
            except Exception as e:
                print(f"  상세 실패 {it['id']}: {e}", file=sys.stderr)
                if old:
                    out.append(old)
                continue
            p["dong"] = name
            out.append({k: p.get(k) for k in COMPACT})
            fetched += 1
    save_json(path, {
        "updated_at": started.isoformat(timespec="seconds"),
        "keep_days": ALL_KEEP_DAYS,
        "dongs": [n for _, n in dongs],
        "count": len(out),
        "programs": out,
    })
    print(f"완료: {len(out)}개 (새로 받음 {fetched}, 재사용 {reused})")


if __name__ == "__main__":
    if "--all" in sys.argv:
        main_all()
    else:
        main()
