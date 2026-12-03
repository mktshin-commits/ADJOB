import requests
from bs4 import BeautifulSoup
import argparse
import json
import time
import random
import re
import datetime

# 1. 직무 분류 사전 설정 (카테고리별 키워드)
#    index.html 의 퀵 탭 / script.js 의 JOB_CATEGORIES 와 같은 7개 체계를 쓴다.
#    AE · 기획/전략 · AI크리에이티브 · 디자인 · AI마케터 · 소셜/콘텐츠 · 테크/AI
CATEGORY_KEYWORDS = {
    "AE": [
        "AE", "어카운트", "Account Executive", "Account Manager", "캠페인 매니저", "캠페인매니저",
        "캠페인 관리", "캠페인관리", "광고 영업", "광고영업", "광고영업팀", "마케팅 영업", "마케팅영업",
        "고객사 관리", "고객사관리", "광고주 관리", "광고주관리", "프로젝트 매니저", "프로젝트매니저",
    ],
    "기획/전략": [
        "AP", "매체 플래너", "매체플래너", "미디어 플래너", "미디어플래너", "캠페인 플래너", "플래너", "플래닝",
        "전략기획", "브랜드 전략", "브랜드전략", "마케팅 전략", "마케팅전략", "브랜드 기획", "브랜드기획",
        "마케팅 기획", "마케팅기획", "서비스 기획", "사업 기획", "사업기획", "IMC",
        "프로덕트 오너", "프로덕트오너", "PO", "기획", "전략",
    ],
    "AI크리에이티브": [
        # 카피·영상·공간 제작 + 생성형 AI 로 만드는 제작 직군
        "AI 크리에이티브", "AI크리에이티브", "AI 영상", "AI영상", "AI 이미지", "AI이미지",
        "AI 제작", "AI제작", "생성형 영상", "생성형영상", "생성형 이미지", "생성형이미지",
        "미드저니", "Midjourney", "Runway", "Sora", "소라",
        "카피라이터", "카피", "크리에이티브 디렉터", "크리에이티브", "CD",
        "영상 PD", "영상PD", "유튜브 PD", "광고 PD", "PD", "영상 편집", "영상편집", "편집자",
        "콘텐츠 제작", "콘텐츠제작", "영상 제작", "영상제작", "제작", "촬영", "연출", "시나리오", "작가",
        "전시", "팝업", "공간 기획", "공간기획", "행사 기획", "행사기획", "이벤트 기획", "프로모션 기획", "프로모션기획",
    ],
    "디자인": [
        "디자이너", "디자인", "아트디렉터", "아트 디렉터", "아트",
        "UI/UX", "UIUX", "UI", "UX", "웹디자인", "웹디", "그래픽",
        "모션그래픽", "모션 그래픽", "모션", "브랜드 디자인", "브랜드디자인", "패키지 디자인", "패키지",
        "편집디자인", "편집 디자인", "시각디자인", "시각 디자인", "컨셉디자인", "제품디자인", "3D",
        "일러스트",
    ],
    "AI마케터": [
        "AI 마케터", "AI마케터", "AI 마케팅", "AI마케팅", "AI 광고", "AI광고",
        "퍼포먼스 마케팅", "퍼포먼스마케팅", "퍼포먼스 마케터", "퍼포먼스마케터", "퍼포먼스",
        "그로스", "미디어 바잉", "미디어바잉", "바잉", "매체 운영", "매체운영", "매체사", "미디어렙",
        "ROAS", "CPA", "CRM", "데이터 분석", "데이터분석", "GA4", "마케팅 자동화", "마케팅자동화",
        "생성형 AI", "생성형AI", "프롬프트", "에이전트", "AX", "SA", "DA", "SEM", "SEO",
        "광고 운영", "광고운영", "광고운영지원", "온라인 광고", "온라인광고", "디지털 광고", "디지털광고",
        "광고 마케터", "광고마케터", "앱 마케팅", "앱마케팅", "A/B 테스트", "리타게팅",
        "마케팅", "마케터",
    ],
    "소셜/콘텐츠": [
        "SNS", "소셜", "인플루언서", "바이럴", "콘텐츠 마케터", "콘텐츠마케터",
        "콘텐츠 에디터", "콘텐츠에디터", "에디터", "블로그", "커뮤니티", "채널 운영", "채널운영",
        "숏폼", "릴스", "틱톡", "유튜브", "콘텐츠",
    ],
    "테크/AI": [
        "개발자", "개발팀", "개발직", "엔지니어", "프론트엔드", "프론트 엔드", "백엔드", "백 엔드", "풀스택", "소프트웨어",
        "데이터 엔지니어", "데이터엔지니어", "데이터 사이언티스트", "머신러닝", "딥러닝", "AI 개발", "AI개발", "AI 엔지니어",
        "LLM", "RAG", "인프라", "DevOps", "IT", "테크", "앱 개발", "앱개발", "웹 개발", "웹개발", "서버 개발", "서버",
        "클라우드", "프로그래밍", "정보보안", "네트워크", "QA", "프로그래머",
    ],
}

# AE 의 약어 키워드(AM·PM·클라이언트)를 인정하는 광고/대행 문맥어
AE_CONTEXT = ["광고", "대행", "캠페인", "프로모션", "이벤트", "BTL", "어카운트", "AE", "매체"]
AE_WEAK_KEYWORDS = ["AM", "PM", "클라이언트"]

# "AI"는 단독으로는 개발 공고인지 마케팅 공고인지 알 수 없어 문맥어와 함께 볼 때만 분류한다.
AI_MARKETING_CONTEXT = ["마케팅", "마케터", "광고", "퍼포먼스", "캠페인", "그로스", "CRM", "콘텐츠"]
AI_TECH_CONTEXT = ["개발", "엔지니어", "서비스", "플랫폼", "솔루션", "리서처", "연구", "모델",
                   "백엔드", "프론트", "인프라", "데이터", "LLM", "RAG", "프로덕트"]

# 브라우저처럼 보이기 위한 User-Agent 리스트
USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
]

# 확장된 검색 키워드 리스트 (2026-12 지시: 광고·마케팅·제작·영상제작·전시행사·팝업 등 업종으로 수집 범위 확대)
#   - '팝업' 단독은 팝업스토어 판매·알바 공고가 대량 섞여 들어와 '팝업 기획'으로 좁혔다(드라이런 확인).
SEARCH_KEYWORDS = [
    "광고 대행사", "디지털 대행사", "미디어렙", "퍼포먼스 마케팅", "종합 광고 대행사",
    "AI 마케팅", "AI 마케터", "AX", "퍼포먼스 마케터",
    "광고회사", "마케팅회사", "제작회사", "영상제작", "전시행사", "팝업 기획",
]

# 검색 범위를 넓히면서 섞여 들어오는 다른 업종 공고(제조·물류·유통 판매직·단기 알바)를 제목 기준으로 걸러낸다.
EXCLUDE_TITLE_KEYWORDS = [
    "아르바이트", "알바", "캐셔", "조리", "주방", "서빙", "바리스타", "판매사원", "판매직", "매장직",
    "스탭", "스태프", "행사도우미", "안내데스크", "경비원", "청소",
    "크레인", "호이스트", "지게차", "용접", "금형", "생산직", "단순생산", "자동차부품", "물류센터",
]


def is_irrelevant(title):
    """제목에 다른 업종 신호가 뚜렷한 공고인지 판단한다(공백 무시)."""
    compact = (title or "").replace(" ", "")
    return any(k in compact for k in EXCLUDE_TITLE_KEYWORDS)


# '제작회사'처럼 제조업까지 같이 검색되는 키워드는 제목에 광고·제작 업종 신호가 있을 때만 받는다.
KEYWORD_TITLE_HINTS = {
    "제작회사": ["영상", "전시", "콘텐츠", "광고", "미디어", "스튜디오", "행사", "팝업", "디자인", "웹툰", "애니"],
}


def keyword_relevant(keyword, title):
    hints = KEYWORD_TITLE_HINTS.get(keyword)
    if not hints:
        return True
    compact = (title or "").replace(" ", "")
    return any(h in compact for h in hints)


def normalize_deadline(raw, today=None):
    """사람인·잡코리아가 주는 마감 표기를 YYYY-MM-DD 또는 '상시채용'으로 정규화한다.
    ('~ 12/04(금)', 'D-5', '내일마감', '오늘마감', '채용시마감' 등)"""
    today = today or datetime.date.today()
    if not raw:
        return "상시채용"
    raw = str(raw).strip()
    if any(k in raw for k in ("상시", "채용시", "수시")):
        return "상시채용"
    if "오늘" in raw:
        return today.isoformat()
    if "내일" in raw:
        return (today + datetime.timedelta(days=1)).isoformat()

    # 'D-5' 형태
    m = re.search(r'D\s*-\s*(\d+)', raw, re.IGNORECASE)
    if m:
        return (today + datetime.timedelta(days=int(m.group(1)))).isoformat()

    m = re.search(r'(\d{4})[-./](\d{1,2})[-./](\d{1,2})', raw)
    if m:
        try:
            return datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3))).isoformat()
        except ValueError:
            return "상시채용"

    m = re.search(r'(\d{1,2})\s*[/.]\s*(\d{1,2})', raw)
    if m:
        month, day = int(m.group(1)), int(m.group(2))
        try:
            d = datetime.date(today.year, month, day)
        except ValueError:
            return "상시채용"
        # 연말/연초 표기 보정: 6개월 이상 과거면 내년 공고로 본다
        if (today - d).days > 180:
            try:
                d = datetime.date(today.year + 1, month, day)
            except ValueError:
                pass
        return d.isoformat()

    return "상시채용"


def normalize_posted(raw, today=None):
    """'등록일 26/11/04' 같은 표기를 YYYY-MM-DD로 정규화한다."""
    today = today or datetime.date.today()
    if not raw:
        return today.isoformat()
    m = re.search(r'(\d{2,4})[-./](\d{1,2})[-./](\d{1,2})', str(raw))
    if not m:
        return today.isoformat()
    year, month, day = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if year < 100:
        year += 2000
    try:
        return datetime.date(year, month, day).isoformat()
    except ValueError:
        return today.isoformat()


def _has_keyword(text, compact, keyword):
    """공백 차이('퍼포먼스마케터' vs '퍼포먼스 마케터')를 무시하고 매칭한다.
    짧은 영문 약어(AI·UI·IT·CD 등)는 단어 경계로만 매칭해 'GUI', 'DIGITAL' 같은 단어에 걸리지 않게 한다."""
    kw = keyword.lower()
    if re.fullmatch(r'[a-z][a-z0-9/.#+-]*', kw) and len(kw) <= 4:
        return re.search(r'(?<![a-z0-9])' + re.escape(kw) + r'(?![a-z0-9])', text) is not None
    return kw.replace(' ', '') in compact


def _classify_text(text):
    compact = re.sub(r'\s+', '', text)
    matched = []
    ae_context = any(_has_keyword(text, compact, k) for k in AE_CONTEXT)

    for category, keywords in CATEGORY_KEYWORDS.items():
        for kw in keywords:
            if _has_keyword(text, compact, kw):
                matched.append(category)
                break
        else:
            if category == "AE" and ae_context:
                if any(_has_keyword(text, compact, kw) for kw in AE_WEAK_KEYWORDS):
                    matched.append(category)

    if _has_keyword(text, compact, "AI"):
        is_marketing = any(_has_keyword(text, compact, k) for k in AI_MARKETING_CONTEXT)
        is_tech = any(_has_keyword(text, compact, k) for k in AI_TECH_CONTEXT)
        if is_marketing and "AI마케터" not in matched:
            matched.append("AI마케터")
        if is_tech and "테크/AI" not in matched:
            matched.append("테크/AI")
        if not is_marketing and not is_tech and not matched:
            matched.append("테크/AI")

    return matched


def get_category(title, tech_tags=None):
    """제목을 먼저 보고, 제목만으로 분류되지 않을 때만 직무 태그로 보완한다.
    (태그까지 함께 쓰면 사람인 AE 공고가 거의 모든 탭에 걸려 탭이 구분 역할을 못 한다.)"""
    tech_tags = tech_tags or []
    matched = _classify_text((title or "").lower())
    if not matched and tech_tags:
        matched = _classify_text((title + " " + " ".join(tech_tags)).lower())
    return matched


def collect_tags(job, selectors):
    """공고 카드에서 직무 태그(사람인 '직무분야' 링크 등)를 모아 중복 없이 돌려준다."""
    tags = []
    for selector in selectors:
        for el in job.select(selector):
            value = el.get_text(strip=True).strip(",·/")
            if value and value not in tags and not value.startswith("외"):
                tags.append(value)
        if tags:
            break
    return tags[:8]


def parse_saramin_list(html, stats=None):
    """사람인 검색 결과 HTML(.item_recruit)을 공고 목록으로 변환한다."""
    soup = BeautifulSoup(html, 'html.parser')
    job_list = soup.select('.item_recruit')
    results = []
    stats = stats if stats is not None else {}

    for job in job_list:
        try:
            company_el = job.select_one('.area_corp .corp_name a') or job.select_one('.corp_name a')
            if not company_el:
                continue
            company = company_el.get_text(strip=True)

            title_el = job.select_one('.area_job .job_tit a') or job.select_one('.job_tit a')
            if not title_el:
                continue
            title = title_el.get_text(strip=True)
            if is_irrelevant(title):
                stats['excluded'] = stats.get('excluded', 0) + 1
                continue
            href = title_el.get('href', '')
            link = "https://www.saramin.co.kr" + href if href.startswith('/') else href

            conditions = [" ".join(el.get_text(" ", strip=True).split())
                          for el in job.select('.area_job .job_condition span')]
            loc = "전국"
            exp = "경력무관"
            for idx, cond in enumerate(conditions):
                if re.search(r'(경력|신입|무관)', cond):
                    exp = cond
                    # 지역 표기가 없는 공고는 첫 span이 경력 조건이다
                    if idx == 0:
                        loc = "전국"
                    break
                if idx == 0:
                    loc = cond
            salary = "면접 후 결정"
            for cond in conditions:
                if "만원" in cond or "만 원" in cond:
                    salary = cond
                    break

            deadline_el = job.select_one('.job_date .date')
            deadline = normalize_deadline(deadline_el.text if deadline_el else "")
            posted_el = job.select_one('.job_sector .job_day')
            posted = normalize_posted(posted_el.text if posted_el else "")

            # 직무 태그 수집 (예: '그래픽디자인, 광고디자인, 퍼포먼스마케팅 … 외')
            tags = collect_tags(job, ['.area_job .job_sector a', '.job_sector a', '.job_sector span:not(.job_day)'])

            results.append({
                "platform": "Saramin",
                "company": company,
                "title": title,
                "matchedCategories": get_category(title, tags),
                "experience": [exp],
                "location": loc,
                "salary": salary,
                "deadline": deadline,
                "posted_date": posted,
                "url": link,
                "techStack": tags,
                "isMember": False
            })
        except Exception:
            continue
    return results


def parse_jobkorea_list(html, stats=None):
    """잡코리아 검색 결과 HTML(.post-list-info)을 공고 목록으로 변환한다."""
    soup = BeautifulSoup(html, 'html.parser')
    job_list = soup.select('.post-list-info') or soup.select('.list-post .post')
    results = []
    stats = stats if stats is not None else {}

    for job in job_list:
        try:
            company_el = job.select_one('.post-list-corp a') or job.select_one('.name a')
            if not company_el:
                continue
            company = company_el.get_text(strip=True)

            title_el = job.select_one('.information-title a') or job.select_one('.title a')
            if not title_el:
                continue
            title = title_el.get_text(strip=True)
            if is_irrelevant(title):
                stats['excluded'] = stats.get('excluded', 0) + 1
                continue
            href = title_el.get('href', '')
            link = href if href.startswith('http') else "https://www.jobkorea.co.kr" + href

            exp_el = job.select_one('.experience')
            loc_el = job.select_one('.location')
            deadline_el = job.select_one('.date')

            exp = " ".join(exp_el.get_text(" ", strip=True).split()) if exp_el else "경력무관"
            loc = " ".join(loc_el.get_text(" ", strip=True).split()) if loc_el else "전국"
            deadline = normalize_deadline(deadline_el.get_text() if deadline_el else "")

            tags = collect_tags(job, ['.job_sector a', '.job-sector a', '.sector a', '.job_sector span'])

            results.append({
                "platform": "JobKorea",
                "company": company,
                "title": title,
                "matchedCategories": get_category(title, tags),
                "experience": [exp],
                "location": loc,
                "salary": "면접 후 결정",
                "deadline": deadline,
                "url": link,
                "techStack": tags,
                "isMember": False
            })
        except Exception:
            continue
    return results


def crawl_jobkorea(keyword):
    """잡코리아에서 키워드로 공고 수집 (최신 셀렉터 반영)"""
    print(f"[잡코리아] '{keyword}' 수집 시작...")
    url = f"https://www.jobkorea.co.kr/Search/?stext={keyword}"
    headers = {"User-Agent": random.choice(USER_AGENTS)}

    try:
        response = requests.get(url, headers=headers, timeout=20)
        stats = {}
        results = parse_jobkorea_list(response.text, stats)
        before = len(results)
        results = [r for r in results if keyword_relevant(keyword, r["title"])]
        print(f"[잡코리아] '{keyword}' {len(results)}건 수집 (다른 업종 제외 {stats.get('excluded', 0) + before - len(results)}건)")
        return results
    except Exception as e:
        print(f"[잡코리아] 에러: {e}")
        return []


def crawl_saramin(keyword):
    """사람인에서 키워드로 공고 수집 (최신 셀렉터 반영)"""
    print(f"[사람인] '{keyword}' 수집 시작...")
    url = f"https://www.saramin.co.kr/zf_user/search?searchword={keyword}"
    headers = {"User-Agent": random.choice(USER_AGENTS)}

    try:
        response = requests.get(url, headers=headers, timeout=20)
        stats = {}
        results = parse_saramin_list(response.text, stats)
        before = len(results)
        results = [r for r in results if keyword_relevant(keyword, r["title"])]
        filled = sum(1 for r in results if r["techStack"])
        print(f"[사람인] '{keyword}' {len(results)}건 수집 (직무 태그 {filled}건, 다른 업종 제외 {stats.get('excluded', 0) + before - len(results)}건)")
        return results
    except Exception as e:
        print(f"[사람인] 에러: {e}")
        return []


def save_to_json(new_data, dry_run=False):
    """수집된 데이터를 jobs.json 파일에 누적(Merge)하여 저장 (중복 제거 및 회원사 체크)"""
    file_path = "jobs.json"
    today_str = time.strftime("%Y-%m-%d")

    # 회원사 명단 로드
    try:
        with open('members.json', 'r', encoding='utf-8') as f:
            members = json.load(f)
    except:
        members = []

    # 기존 데이터 로드
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            existing_data = json.load(f)
    except:
        existing_data = []

    existing_urls = {item['url'] for item in existing_data}
    # 같은 공고가 검색어마다 다른 URL로 잡히므로 (회사명, 제목)으로도 중복을 막는다
    existing_keys = {(item.get('company', '').strip(), item.get('title', '').strip()) for item in existing_data}

    added_count = 0
    for item in new_data:
        key = (item.get('company', '').strip(), item.get('title', '').strip())
        if item['url'] in existing_urls or key in existing_keys:
            continue
        # 회원사 여부 체크 (회사명 포함 여부로 판별)
        item['isMember'] = any(m in item['company'] or item['company'] in m for m in members)
        item['posted_date'] = item.get('posted_date') or today_str
        # ID 부여 (역순 정렬을 위해)
        item['id'] = len(existing_data) + 1
        existing_data.append(item)
        existing_urls.add(item['url'])
        existing_keys.add(key)
        added_count += 1

    if dry_run:
        print(f"\n[드라이런] 신규 {added_count}건 (기존 {len(existing_data) - added_count}건, 저장하지 않음)")
        return added_count

    try:
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(existing_data, f, ensure_ascii=False, indent=4)
        print(f"\n[완료] {added_count}건의 새로운 공고가 추가되었습니다. (총 {len(existing_data)}건)")
    except Exception as e:
        print(f"저장 에러: {e}")
    return added_count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="ADJOB 채용 공고 크롤러")
    parser.add_argument("--dry-run", action="store_true", help="jobs.json에 쓰지 않고 결과만 확인")
    parser.add_argument("--keyword", action="append", help="검색 키워드 지정 (여러 번 사용 가능)")
    parser.add_argument("--site", choices=["saramin", "jobkorea", "both"], default="both", help="수집 대상 사이트")
    args = parser.parse_args()

    keywords = args.keyword if args.keyword else SEARCH_KEYWORDS
    all_results = []

    for kw in keywords:
        if args.site in ("jobkorea", "both"):
            all_results += crawl_jobkorea(kw)
            time.sleep(random.uniform(1, 2))
        if args.site in ("saramin", "both"):
            all_results += crawl_saramin(kw)
            time.sleep(random.uniform(1, 2))

    if args.dry_run and all_results:
        from collections import Counter
        print(f"\n[드라이런 요약] 수집 {len(all_results)}건")
        print("카테고리:", dict(Counter(c for r in all_results for c in r['matchedCategories'])))
        print("직무 태그 보유:", sum(1 for r in all_results if r['techStack']), "건")
        for r in all_results[:5]:
            print(" -", r['company'], "|", r['title'], "|", r['matchedCategories'], "|", r['techStack'])

    if all_results:
        save_to_json(all_results, dry_run=args.dry_run)
    else:
        print("수집된 데이터가 없습니다.")
