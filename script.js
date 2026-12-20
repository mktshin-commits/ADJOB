let ALL_JOBS = []; // Data from jobs.json will be stored here
let KODA_MEMBERS = []; // Data from members.json will be stored here

// 회원사 판정은 부분 일치가 아니라 정규화한 회사명의 정확 일치로 한다.
// (예: '유메타랩'·'메타써치'는 회원사 '메타'와 다르고, '제이숲'은 회원사 '숲'과 다르다.)
// 공백·법인 표기·괄호 병기·영문 표기 같은 표기 차이만 흡수한다.
const MEMBER_NAME_ALIASES = {
    '아드리엘': ['Adriel'],
    '메타': ['Meta'],
    '숲': ['SOOP'],
    '틱톡': ['TikTok'],
    '네이버': ['Naver'],
    '카카오': ['Kakao'],
    '카페24': ['Cafe24'],
    // 그룹명이 앞에 붙은 표기 (같은 회사의 다른 표기)
    '메조미디어': ['씨제이메조미디어', 'CJ메조미디어'],
    '나스미디어': ['케이티나스미디어', 'KT나스미디어'],
    '구글코리아': ['Google Korea'],
    '크리테오코리아': ['Criteo Korea'],
    '엑솔라코리아': ['Xsolla Korea'],
    '게티이미지코리아': ['Getty Images Korea'],
    '젤리피쉬코리아': ['Jellyfish Korea'],
    '닐슨미디어코리아': ['Nielsen Korea', 'Nielsen Media Korea']
};

function normalizeCompanyName(name) {
    if (!name) return '';
    let text = String(name).toLowerCase().trim();
    // 법인 표기 제거: 주식회사·(주)·㈜·유한회사·(유)·사단법인 등
    text = text.replace(/주식회사|유한회사|사단법인|재단법인|합자회사|합명회사/g, ' ');
    text = text.replace(/[（(]\s*(주|유|사|재)\s*[)）]/g, ' ');
    text = text.replace(/㈜|㈔|㈖/g, ' ');
    const corpTokens = ['inc', 'llc', 'ltd', 'corp', 'corporation', 'company', 'co'];
    return text
        .split(/[^a-z0-9가-힣]+/)
        .filter(Boolean)
        .filter(token => !corpTokens.includes(token))
        .join('');
}

const memberKeysCache = new Map();
function getMemberNameKeys(member) {
    if (memberKeysCache.has(member)) return memberKeysCache.get(member);
    const variants = new Set([member]);
    const paren = String(member).match(/^(.*?)[（(]([^)）]*)[)）]\s*$/);
    if (paren) {
        variants.add(paren[1]);
        // '(활동중단)' 같은 상태 표기는 회사명 별칭이 아니다.
        if (!/활동중단|휴업|폐업/.test(paren[2])) variants.add(paren[2]);
        variants.add(String(member).replace(/[()（）]/g, ''));
    }
    (MEMBER_NAME_ALIASES[member] || []).forEach(alias => variants.add(alias));
    const keys = new Set([...variants].map(normalizeCompanyName).filter(Boolean));
    memberKeysCache.set(member, keys);
    return keys;
}

function companyMatchesMember(company, member) {
    const key = normalizeCompanyName(company);
    return !!key && getMemberNameKeys(member).has(key);
}

function isMemberCompany(company) {
    return KODA_MEMBERS.some(member => companyMatchesMember(company, member));
}

// 1. 직무 분류 엔진 설정 (컬러 매핑 포함)
//    탭 순서와 동일하게 정의한다: AE · 기획/전략 · AI크리에이티브 · 디자인 · AI마케터 · 소셜/콘텐츠 · 테크/AI
const JOB_CATEGORIES = {
    "AE": {
        // 어카운트(고객사 대응·캠페인 운영) 직군. AM·PM·클라이언트는 다른 직군에도 흔히 쓰이는 약어라
        // weakKeywords 로 두고, 광고/대행 문맥(아래 AE_CONTEXT)이 함께 있을 때만 AE 로 분류한다.
        keywords: ["AE", "어카운트", "Account Executive", "Account Manager", "캠페인 매니저", "캠페인매니저",
                   "캠페인 관리", "캠페인관리", "광고 영업", "광고영업", "광고영업팀", "마케팅 영업", "마케팅영업",
                   "고객사 관리", "고객사관리", "광고주 관리", "광고주관리", "프로젝트 매니저", "프로젝트매니저"],
        weakKeywords: ["AM", "PM", "클라이언트"],
        color: "#E0E7FF", 
        textColor: "#3730A3", // 인디고 계열
        chartColor: "#6366F1"
    },
    "기획/전략": {
        keywords: ["AP", "매체 플래너", "매체플래너", "미디어 플래너", "미디어플래너", "캠페인 플래너", "플래너", "플래닝",
                   "전략기획", "브랜드 전략", "브랜드전략", "마케팅 전략", "마케팅전략", "브랜드 기획", "브랜드기획",
                   "마케팅 기획", "마케팅기획", "서비스 기획", "사업 기획", "사업기획", "IMC",
                   "프로덕트 오너", "프로덕트오너", "PO", "기획", "전략"],
        color: "#E0F2FE", 
        textColor: "#0369A1",
        chartColor: "#0EA5E9"
    },
    "AI크리에이티브": {
        // 카피·영상·공간 제작 + 생성형 AI 로 만드는 제작 직군
        keywords: ["AI 크리에이티브", "AI크리에이티브", "AI 영상", "AI영상", "AI 이미지", "AI이미지",
                   "AI 제작", "AI제작", "생성형 영상", "생성형영상", "생성형 이미지", "생성형이미지",
                   "미드저니", "Midjourney", "Runway", "Sora", "소라",
                   "카피라이터", "카피", "크리에이티브 디렉터", "크리에이티브", "CD",
                   "영상 PD", "영상PD", "유튜브 PD", "광고 PD", "PD", "영상 편집", "영상편집", "편집자",
                   "콘텐츠 제작", "콘텐츠제작", "영상 제작", "영상제작", "제작", "촬영", "연출", "시나리오", "작가",
                   "전시", "팝업", "공간 기획", "공간기획", "행사 기획", "행사기획", "이벤트 기획", "프로모션 기획", "프로모션기획"],
        color: "#FCE7F3", 
        textColor: "#BE185D", // 핑크 계열
        chartColor: "#EC4899"
    },
    "디자인": {
        keywords: ["디자이너", "디자인", "아트디렉터", "아트 디렉터", "아트",
                   "UI/UX", "UIUX", "UI", "UX", "웹디자인", "웹디", "그래픽",
                   "모션그래픽", "모션 그래픽", "모션", "브랜드 디자인", "브랜드디자인", "패키지 디자인", "패키지",
                   "편집디자인", "편집 디자인", "시각디자인", "시각 디자인", "컨셉디자인", "제품디자인", "3D",
                   "일러스트"],
        color: "#F3E8FF", 
        textColor: "#7E22CE", // 퍼플 계열
        chartColor: "#A855F7"
    },
    "AI마케터": {
        keywords: ["AI 마케터", "AI마케터", "AI 마케팅", "AI마케팅", "AI 광고", "AI광고",
                   "퍼포먼스 마케팅", "퍼포먼스마케팅", "퍼포먼스 마케터", "퍼포먼스마케터", "퍼포먼스",
                   "그로스", "미디어 바잉", "미디어바잉", "바잉", "매체 운영", "매체운영", "매체사", "미디어렙",
                   "ROAS", "CPA", "CRM", "데이터 분석", "데이터분석", "GA4", "마케팅 자동화", "마케팅자동화",
                   "생성형 AI", "생성형AI", "프롬프트", "에이전트", "AX", "SA", "DA", "SEM", "SEO",
                   "광고 운영", "광고운영", "광고운영지원", "온라인 광고", "온라인광고", "디지털 광고", "디지털광고",
                   "광고 마케터", "광고마케터", "앱 마케팅", "앱마케팅", "A/B 테스트", "리타게팅",
                   "마케팅", "마케터"],
        color: "#F0FDF4", 
        textColor: "#15803D",
        chartColor: "#10B981"
    },
    "소셜/콘텐츠": {
        keywords: ["SNS", "소셜", "인플루언서", "바이럴", "콘텐츠 마케터", "콘텐츠마케터", 
                   "콘텐츠 에디터", "콘텐츠에디터", "에디터", "블로그", "커뮤니티", "채널 운영", "채널운영",
                   "숏폼", "릴스", "틱톡", "유튜브", "콘텐츠"],
        color: "#FFF7ED", 
        textColor: "#C2410C",
        chartColor: "#F59E0B"
    },
    "테크/AI": {
        keywords: ["개발자", "개발팀", "개발직", "엔지니어", "프론트엔드", "프론트 엔드", "백엔드", "백 엔드", "풀스택", "소프트웨어",
                   "데이터 엔지니어", "데이터엔지니어", "데이터 사이언티스트", "머신러닝", "딥러닝", "AI 개발", "AI개발", "AI 엔지니어",
                   "LLM", "RAG", "인프라", "DevOps", "IT", "테크", "앱 개발", "앱개발", "웹 개발", "웹개발", "서버 개발", "서버",
                   "클라우드", "프로그래밍", "정보보안", "네트워크", "QA", "프로그래머"],
        color: "#EFF6FF", 
        textColor: "#1D4ED8", // 블루 계열
        chartColor: "#3B82F6"
    }
};

// AE 의 약어 키워드(AM·PM·클라이언트)를 인정하는 광고/대행 문맥어
const AE_CONTEXT = ["광고", "대행", "캠페인", "프로모션", "이벤트", "BTL", "어카운트", "AE", "매체"];

// "AI"는 단독으로 쓰이면 개발 공고와 마케팅 공고를 구분할 수 없으므로 문맥어와 함께 볼 때만 분류한다.
const AI_MARKETING_CONTEXT = ["마케팅", "마케터", "광고", "퍼포먼스", "캠페인", "그로스", "CRM", "콘텐츠"];
const AI_TECH_CONTEXT = ["개발", "엔지니어", "서비스", "플랫폼", "솔루션", "리서처", "연구", "모델", "백엔드", "프론트", "인프라", "데이터", "LLM", "RAG", "프로덕트"];

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// 짧은 영문 약어(AI·UI·IT·CD 등)는 단어 경계로만 매칭해 'GUI', 'DIGITAL' 같은 단어에 걸리지 않게 한다.
function hasKeyword(haystack, compactText, keyword) {
    const kw = keyword.toLowerCase();
    if (/^[a-z][a-z0-9/.#+-]*$/.test(kw) && kw.length <= 4) {
        const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(kw)}([^a-z0-9]|$)`, "i");
        return pattern.test(haystack);
    }
    return compactText.includes(kw.replace(/\s+/g, ""));
}

function classifyText(text) {
    const matched = new Set();
    const compact = text.replace(/\s+/g, "");

    const aeContext = AE_CONTEXT.some(k => hasKeyword(text, compact, k));

    for (const [category, data] of Object.entries(JOB_CATEGORIES)) {
        for (const kw of data.keywords) {
            if (hasKeyword(text, compact, kw)) {
                matched.add(category);
                break;
            }
        }
        if (data.weakKeywords && aeContext) {
            for (const kw of data.weakKeywords) {
                if (hasKeyword(text, compact, kw)) {
                    matched.add(category);
                    break;
                }
            }
        }
    }

    // AI 문맥 판별 ("AI" 단독 매칭 금지)
    if (hasKeyword(text, compact, "AI")) {
        const isMarketing = AI_MARKETING_CONTEXT.some(k => hasKeyword(text, compact, k));
        const isTech = AI_TECH_CONTEXT.some(k => hasKeyword(text, compact, k));
        if (isMarketing) matched.add("AI마케터");
        if (isTech) matched.add("테크/AI");
        // 문맥어가 전혀 없고 다른 분류도 없으면 AI 직군으로 본다.
        if (!isMarketing && !isTech && matched.size === 0) matched.add("테크/AI");
    }
    return matched;
}

// 카드·상세에서 태그를 보여줄 때는 구분이 뚜렷한 직군을 앞세우고, 가장 넓은 '기획/전략'은 뒤로 둔다.
const CATEGORY_DISPLAY_ORDER = ["AE", "디자인", "테크/AI", "AI크리에이티브", "AI마케터", "소셜/콘텐츠", "기획/전략"];

function sortCategoriesForDisplay(categories) {
    return [...categories].sort((a, b) => {
        const ia = CATEGORY_DISPLAY_ORDER.indexOf(a);
        const ib = CATEGORY_DISPLAY_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
}

function matchCategories(title, techStacks = []) {
    const tags = Array.isArray(techStacks) ? techStacks : [];
    const titleText = String(title || "").toLowerCase();

    // 제목을 먼저 본다. 제목만으로 분류되지 않을 때만 직무 태그(사람인 '직무분야')로 보완한다.
    // (태그까지 같이 쓰면 사람인 AE 공고가 거의 모든 탭에 걸려 탭이 구분 역할을 못 하기 때문)
    let matched = classifyText(titleText);
    if (matched.size === 0 && tags.length > 0) {
        matched = classifyText((titleText + " " + tags.join(" ")).toLowerCase());
    }

    return Array.from(matched);
}

// View Toggle Elements
const tabBtns = document.querySelectorAll('.tab-btn');
const feedView = document.getElementById('feedView');
const tableView = document.getElementById('tableView');

// Elements
const jobListEl = document.getElementById('jobList');
const countEl = document.getElementById('count');
const resultSummaryEl = document.querySelector('.result-count'); // 요약 텍스트 영역
const detailModal = document.getElementById('detailModal');
const closeModal = document.getElementById('closeModal');
const modalBody = document.getElementById('modalBody');
const memberTableBody = document.getElementById('memberTableBody');
let showAllMembers = false;
const memberListToggle = document.getElementById('memberListToggle');
if (memberListToggle) {
    memberListToggle.addEventListener('click', () => {
        showAllMembers = !showAllMembers;
        renderTable();
    });
}

// Filters
const searchInput = document.getElementById('searchInput');
const expFilters = document.querySelectorAll('.filter-exp');
const locationFilter = document.getElementById('locationFilter');
const kodaaFilter = document.getElementById('kodaaFilter');
const sortFilter = document.getElementById('sortFilter');
const dateFilter = document.getElementById('dateFilter');
const showExpiredToggle = document.getElementById('showExpiredToggle');
const techChips = document.querySelectorAll('.chip');

let activeTechFilter = null;

// Tab Switching Logic
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // 모든 뷰 숨기기
        document.querySelectorAll('.view-section').forEach(view => view.classList.add('hidden'));

        const targetId = btn.dataset.target;
        document.getElementById(targetId).classList.remove('hidden');

        if (targetId === 'tableView') {
            renderTable();
        } else if (targetId === 'statsView') {
            renderStatsView();
        }
    });
});

// Logo Click Logic
const logoEl = document.querySelector('.logo');
logoEl.addEventListener('click', () => {
    tabBtns.forEach(b => b.classList.remove('active'));
    document.querySelector('[data-target="feedView"]').classList.add('active');
    tableView.classList.add('hidden');
    feedView.classList.remove('hidden');
    
    searchInput.value = '';
    kodaaFilter.checked = false;
    locationFilter.value = '';
    expFilters.forEach(cb => cb.checked = false);
    techChips.forEach(c => c.classList.remove('active'));
    activeTechFilter = null;
    
    applyFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

async function loadData() {
    try {
        try {
            const memberResponse = await fetch('members.json');
            if (memberResponse.ok) {
                KODA_MEMBERS = await memberResponse.json();
            }
        } catch (e) {
            console.warn('members.json 로딩 실패');
        }

        const response = await fetch('jobs.json');
        if (!response.ok) {
            throw new Error('jobs.json 데이터를 불러오는데 실패했습니다.');
        }
        
        const rawJobs = await response.json();
        
        ALL_JOBS = rawJobs.map(job => {
            // 게시일이 없으면 오늘 날짜를 기본값으로 설정 (전문가 조언 반영)
            const todayStr = new Date().toISOString().split('T')[0];
            return {
                ...job,
                posted_date: job.posted_date || todayStr,
                isMember: isMemberCompany(job.company),
                matchedCategories: matchCategories(job.title, job.techStack)
            };
        });
        
        applyFilters(); 
        renderTable(); 
        renderStatsView(); // 통계 초기 렌더링
    } catch (error) {
        console.error('데이터 로딩 에러:', error);
        jobListEl.innerHTML = `<div style="text-align:center; padding: 3rem; color: #718096;">데이터를 불러올 수 없습니다.</div>`;
        // 실제 숫자를 알 수 없으면 0건·- 같은 빈 통계를 보여주지 않는다.
        const dash = document.getElementById('statsDashboard');
        if (dash) dash.style.display = 'none';
        renderStatsView();
    }
}

function renderJobs(jobs) {
    jobListEl.innerHTML = '';
    
    // 결과 요약 표시
    const categoryText = activeTechFilter ? `[${activeTechFilter}] 분야 ` : '';
    resultSummaryEl.innerHTML = `현재 ${categoryText}공고 총 <span id="count">${jobs.length}</span>건`;

    if(jobs.length === 0) {
        jobListEl.innerHTML = '<div style="text-align:center; padding: 3rem; color: #718096;">조건에 맞는 공고가 없습니다.</div>';
        return;
    }

    jobs.forEach(job => {
        const card = document.createElement('div');
        card.className = 'job-card';
        
        const daysLeft = getDaysLeft(job.deadline);
        const isExpired = daysLeft === '마감';
        
        if (isExpired) card.classList.add('expired');

        let kodaBadge = job.isMember ? `<span class="koda-badge">[KODA 회원사]</span>` : '';
        
        // 마감 임박 체크 (3일 이내)
        let urgentBadge = (!isExpired && daysLeft !== '∞' && daysLeft <= 3) 
            ? `<span class="urgent-badge">마감임박</span>` 
            : '';
        
        if (isExpired) {
            urgentBadge = `<span class="badge expired">채용 마감</span>`;
        }

        // 플랫폼 아이콘 (간이 처리)
        let platformIcon = job.platform === 'Saramin' 
            ? 'https://www.saramin.co.kr/favicon.ico' 
            : 'https://www.jobkorea.co.kr/favicon.ico';

        // 하단 태그 구성 (#직무, #경력, #지역)
        const jobCategoryTags = sortCategoriesForDisplay(job.matchedCategories)
            .slice(0, 2).map(cat => `<span>#${cat}</span>`).join('');
        const expTag = job.experience.length > 0 ? `#${job.experience[0]}` : '';
        const locTag = `#${job.location.split(' ')[1] || job.location}`;

        card.innerHTML = `
            <img src="${platformIcon}" class="platform-icon" alt="${job.platform}">
            <div class="job-header">
                <div class="company-wrapper">
                    <span class="company-name">${job.company}</span>
                    ${kodaBadge}
                    ${urgentBadge}
                </div>
                <span class="badge ${isExpired ? 'expired' : ''}">${job.deadline === '상시채용' ? '상시채용' : isExpired ? '마감됨' : 'D-' + daysLeft}</span>
            </div>
            <h2 class="job-title">${job.title}</h2>
            <div class="job-tags">
                ${jobCategoryTags}
                <span>${expTag}</span>
                <span>${locTag}</span>
            </div>
        `;
        
        card.addEventListener('click', () => showDetail(job));
        jobListEl.appendChild(card);
    });
}

function renderStatistics(jobs) {
    const totalJobs = jobs.length;
    
    // 가장 많이 채용한 직무 찾기
    const categoryCounts = {};
    jobs.forEach(job => {
        job.matchedCategories.forEach(cat => {
            categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        });
    });
    const topCategory = Object.keys(categoryCounts).sort((a, b) => categoryCounts[b] - categoryCounts[a])[0] || "-";

    // 가장 많이 채용한 기업 TOP 3
    const companyCounts = {};
    jobs.forEach(job => {
        companyCounts[job.company] = (companyCounts[job.company] || 0) + 1;
    });
    const topCompanies = Object.keys(companyCounts)
        .sort((a, b) => companyCounts[b] - companyCounts[a])
        .slice(0, 3)
        .join(", ") || "-";

    document.getElementById('statTotalJobs').textContent = `${totalJobs}건`;
    document.getElementById('statTopCategory').textContent = topCategory;
    document.getElementById('statTopCompanies').textContent = topCompanies;
}

function getDaysLeft(deadline) {
    if (deadline === '상시채용') return '∞';
    const today = new Date();
    const end = new Date(deadline);
    const diff = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : '마감';
}

function renderTable() {
    if (!memberTableBody) return;
    memberTableBody.innerHTML = '';
    
    // 유니크한 회원사 명단 (대소문자 및 공백 제거 고려)
    const uniqueMembers = [...new Set(KODA_MEMBERS)].map(m => m.trim());
    
    // 회원사별 정보 가공
    const memberData = uniqueMembers.map(company => {
        // 해당 회원사의 공고 찾기 (정규화한 회사명의 정확 일치)
        const companyJobs = ALL_JOBS.filter(job => companyMatchesMember(job.company, company));
        
        // 마감되지 않은 공고만 필터링
        const activeJobs = companyJobs.filter(job => {
            const days = getDaysLeft(job.deadline);
            return days !== '마감';
        });
        
        let totalHiringCount = 0;
        let minDays = 9999; // 기본값 (아주 먼 미래)
        
        activeJobs.forEach(job => {
            // 채용 인원 추산 (0명 -> 1.5명, 그 외 -> 1.0명)
            const hiring = (job.title.includes('0명') || job.title.includes('○명')) ? 1.5 : 1.0;
            totalHiringCount += hiring;

            const days = getDaysLeft(job.deadline);
            const daysNum = days === '∞' ? 999 : parseInt(days);
            if (!isNaN(daysNum) && daysNum < minDays) minDays = daysNum;
        });

        return {
            name: company,
            jobCount: activeJobs.length,
            hiringCount: Math.floor(totalHiringCount),
            minDays: minDays
        };
    });

    // 정렬 로직 (구인 중 우선 -> 마감임박순 -> 가나다순)
    memberData.sort((a, b) => {
        // 1. 구인 중인 기업이 상단으로 (jobCount > 0 이면 위로)
        if (a.jobCount > 0 && b.jobCount === 0) return -1;
        if (a.jobCount === 0 && b.jobCount > 0) return 1;

        // 2. 둘 다 구인 중인 경우 -> 마감임박순 (minDays 오름차순)
        if (a.jobCount > 0 && b.jobCount > 0) {
            if (a.minDays !== b.minDays) {
                return a.minDays - b.minDays;
            }
        }

        // 3. 그 외 (둘 다 구인 없거나 마감일 같음) -> 가나다순
        return a.name.localeCompare(b.name, 'ko');
    });

    // 구인 중인 회원사를 전면에 두고, 진행 중인 공고가 없는 회원사는
    // '공고 없음'으로 줄세우지 않는다. 전체 명단은 버튼으로 펼쳐 볼 수 있다.
    const hiringMembers = memberData.filter(member => member.jobCount > 0);
    const hiringJobCount = hiringMembers.reduce((sum, member) => sum + member.jobCount, 0);
    const summaryEl = document.getElementById('memberHiringSummary');
    if (summaryEl) {
        summaryEl.textContent = hiringMembers.length
            ? `현재 ${hiringMembers.length}개 회원사에서 ${hiringJobCount}건의 채용 공고가 진행 중입니다. 채용 시점에 따라 공고는 달라질 수 있습니다.`
            : '현재 진행 중인 회원사 채용 공고가 없습니다. 채용 시점에 따라 공고는 달라질 수 있습니다.';
    }
    const toggleEl = document.getElementById('memberListToggle');
    if (toggleEl) {
        toggleEl.textContent = showAllMembers ? '구인 중인 회원사만 보기' : '전체 회원사 보기';
    }

    const visibleMembers = showAllMembers ? memberData : hiringMembers;
    if (!visibleMembers.length) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="5" style="text-align:center; color:var(--text-muted);">현재 진행 중인 회원사 채용 공고가 없습니다.</td>`;
        memberTableBody.appendChild(tr);
        return;
    }

    visibleMembers.forEach((member, index) => {
        const tr = document.createElement('tr');
        const isHiring = member.jobCount > 0;

        let statusHtml = isHiring
            ? `<span class="status-hiring">구인 중</span>`
            : `<span class="status-none">—</span>`;

        let actionHtml = isHiring
            ? `<button class="action-btn" onclick="filterByCompany('${member.name}')">공고 보기</button>`
            : `<span style="color:#CBD5E1">—</span>`;

        const countHtml = isHiring
            ? `${member.jobCount}건 <span style="font-size:0.8rem; color:var(--text-muted);">(${member.hiringCount}명)</span>`
            : `<span style="color:var(--text-muted);">—</span>`;

        tr.innerHTML = `
            <td>${index + 1}</td>
            <td style="font-weight: 700;">${member.name}</td>
            <td>${countHtml}</td>
            <td>${statusHtml}</td>
            <td>${actionHtml}</td>
        `;
        memberTableBody.appendChild(tr);
    });
}

let monthlyTrendChart = null;
let jobDistributionChart = null;

function renderStatsView() {
    const statsContainer = document.getElementById('statsView');
    if (!statsContainer) return;

    const shareEl = document.getElementById('kodaShareText');
    const summaryGrid = document.getElementById('statsSummaryGrid');
    if (!ALL_JOBS.length) {
        if (shareEl) shareEl.style.display = 'none';
        if (summaryGrid) summaryGrid.style.display = 'none';
        return;
    }
    if (summaryGrid) summaryGrid.style.display = '';

    const today = new Date();
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(today.getMonth() - 6);
    
    // 1. 핵심 지표 계산
    const thisMonth = today.getMonth();
    const thisYear = today.getFullYear();
    
    const jobsThisMonth = ALL_JOBS.filter(j => {
        const d = new Date(j.posted_date);
        return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
    });
    
    const lastMonthDate = new Date();
    lastMonthDate.setMonth(today.getMonth() - 1);
    const lastMonth = lastMonthDate.getMonth();
    const lastMonthYear = lastMonthDate.getFullYear();
    
    const jobsLastMonth = ALL_JOBS.filter(j => {
        const d = new Date(j.posted_date);
        return d.getMonth() === lastMonth && d.getFullYear() === lastMonthYear;
    });
    
    // 증감률 계산
    const trendPercent = jobsLastMonth.length === 0 ? null : Math.round(((jobsThisMonth.length - jobsLastMonth.length) / jobsLastMonth.length) * 100);
    const trendText = trendPercent === null ? null : (trendPercent >= 0 ? `+${trendPercent}%` : `${trendPercent}%`);
    const trendColor = (trendPercent === null || trendPercent >= 0) ? '#10B981' : '#EF4444';

    // 채용 인원 추산 합계 (이번 달)
    const thisMonthHiring = jobsThisMonth.reduce((acc, j) => acc + ((j.title.includes('0명') || j.title.includes('○명')) ? 1.5 : 1.0), 0);

    document.getElementById('thisMonthJobs').textContent = `${jobsThisMonth.length}건 (${Math.floor(thisMonthHiring)}명)`;
    const monthTrendEl = document.getElementById('monthTrend');
    monthTrendEl.textContent = trendText === null ? '전월 공고 없음' : `전월 대비 ${trendText}`;
    monthTrendEl.style.color = trendColor;

    const activeCompanies = new Set(ALL_JOBS.filter(j => getDaysLeft(j.deadline) !== '마감').map(j => j.company));
    document.getElementById('activeCompanyCount').textContent = `${activeCompanies.size}개사`;

    // 가장 수요 높은 직무
    const catCounts = {};
    ALL_JOBS.filter(j => {
        const d = new Date(j.posted_date);
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(today.getDate() - 30);
        return d >= thirtyDaysAgo;
    }).forEach(j => {
        j.matchedCategories.forEach(c => catCounts[c] = (catCounts[c] || 0) + 1);
    });
    const topJob = Object.keys(catCounts).sort((a,b) => catCounts[b] - catCounts[a])[0] || null;
    const topJobCard = document.getElementById('cardTopJob');
    if (topJobCard) topJobCard.style.display = topJob ? '' : 'none';
    if (topJob) document.getElementById('mostDemandedJob').textContent = topJob;

    // KODA 회원사 공고 안내: 전체 대비 비중(%)을 전면에 내세우지 않고,
    // 회원사 공고 건수와 우선 소개 방식을 함께 알린다.
    const kodaJobs = ALL_JOBS.filter(j => j.isMember);
    if (shareEl) {
        shareEl.style.display = kodaJobs.length ? '' : 'none';
        if (kodaJobs.length) {
            shareEl.textContent = `KODA 회원사 공고 ${kodaJobs.length}건이 인증 배지와 함께 우선 소개되고 있습니다.`;
        }
    }

    // 2. 월별 추이 차트 데이터 (최근 12개월)
    const monthsLabels = [];
    const jobsData = [];
    const compsData = [];
    
    for (let i = 11; i >= 0; i--) {
        const d = new Date();
        d.setMonth(today.getMonth() - i);
        const m = d.getMonth();
        const y = d.getFullYear();
        monthsLabels.push(`${m + 1}월`);
        
        const monthlyJobs = ALL_JOBS.filter(j => {
            const jd = new Date(j.posted_date);
            return jd.getMonth() === m && jd.getFullYear() === y;
        });
        jobsData.push(monthlyJobs.length);
        compsData.push(new Set(monthlyJobs.map(j => j.company)).size);
    }

    if (typeof Chart !== 'undefined') {
    if (monthlyTrendChart) monthlyTrendChart.destroy();
    const ctxTrend = document.getElementById('monthlyTrendChart').getContext('2d');
    monthlyTrendChart = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: monthsLabels,
            datasets: [
                {
                    label: '채용 공고 수',
                    data: jobsData,
                    borderColor: '#2563EB',
                    backgroundColor: 'rgba(37, 99, 235, 0.1)',
                    fill: true,
                    tension: 0.4
                },
                {
                    label: '채용 기업 수',
                    data: compsData,
                    borderColor: '#10B981',
                    backgroundColor: 'transparent',
                    borderDash: [5, 5],
                    tension: 0.4
                }
            ]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'top' } },
            scales: { y: { beginAtZero: true } }
        }
    });

    // 3. 직무별 비중 차트 (Pie)
    const categoryNames = Object.keys(JOB_CATEGORIES);
    const pieData = categoryNames.map(cat => {
        return ALL_JOBS.filter(j => j.matchedCategories.includes(cat)).length;
    });
    const pieColors = categoryNames.map(cat => JOB_CATEGORIES[cat].chartColor || '#94A3B8');

    if (jobDistributionChart) jobDistributionChart.destroy();
    const ctxPie = document.getElementById('jobDistributionChart').getContext('2d');
    jobDistributionChart = new Chart(ctxPie, {
        type: 'doughnut',
        data: {
            labels: categoryNames,
            datasets: [{
                data: pieData,
                backgroundColor: pieColors
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'bottom' } }
        }
    });

    }

    // 4. 기업별 순위 테이블 (최근 6개월)
    const rankingBody = document.getElementById('companyRankingBody');
    rankingBody.innerHTML = '';
    
    const companyStats = {};
    ALL_JOBS.filter(j => new Date(j.posted_date) >= sixMonthsAgo).forEach(j => {
        if (!companyStats[j.company]) {
            companyStats[j.company] = { count: 0, categories: {}, isMember: j.isMember };
        }
        // 채용 인원 추정 로직 (팁 반영)
        // 0명/○명이면 1.5명, 그 외는 1명으로 계산
        const hiringEstimate = (j.title.includes('0명') || j.title.includes('○명')) ? 1.5 : 1.0;
        companyStats[j.company].count += hiringEstimate;
        companyStats[j.company].postingCount = (companyStats[j.company].postingCount || 0) + 1;
        
        j.matchedCategories.forEach(c => {
            companyStats[j.company].categories[c] = (companyStats[j.company].categories[c] || 0) + 1;
        });
    });

    const sortedCompanies = Object.keys(companyStats).sort((a,b) => companyStats[b].count - companyStats[a].count).slice(0, 10);

    sortedCompanies.forEach((name, i) => {
        const data = companyStats[name];
        const topCat = Object.keys(data.categories).sort((a,b) => data.categories[b] - data.categories[a])[0] || "-";
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><span class="rank-badge">${i + 1}</span></td>
            <td style="font-weight:700;">${name}</td>
            <td>${data.postingCount}건 <span style="font-size:0.8rem; color:var(--text-muted);">(${Math.floor(data.count)}명)</span></td>
            <td>${topCat}</td>
            <td>${data.isMember ? '✨ KODA' : '-'}</td>
        `;
        rankingBody.appendChild(tr);
    });
}

window.filterByCompany = function(companyName) {
    tabBtns.forEach(b => b.classList.remove('active'));
    document.querySelector('[data-target="feedView"]').classList.add('active');
    tableView.classList.add('hidden');
    feedView.classList.remove('hidden');
    searchInput.value = companyName;
    applyFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showDetail(job) {
    let kodaBadge = job.isMember ? `<span class="highlight-tag tag-kodaa" style="margin-left:10px;">✨ 인증 회원사</span>` : '';
    const catTags = sortCategoriesForDisplay(job.matchedCategories).map(cat => {
        const style = JOB_CATEGORIES[cat] || { color: '#F1F5F9', textColor: '#475569' };
        return `<span class="highlight-tag" style="background-color: ${style.color}; color: ${style.textColor}; margin-right: 5px;">${cat}</span>`;
    }).join('');
    const techTags = (job.techStack || []).map(tech => `<span>${tech}</span>`).join('');

    modalBody.innerHTML = `
        <div class="modal-company">${job.company} ${kodaBadge}</div>
        <h2 class="modal-title">${job.title}</h2>
        <div style="margin-bottom: 1rem; color: #718096; font-size: 0.95rem; font-weight: 600;">
            <span>📍 ${job.location}</span> | <span>💼 ${job.experience.join(', ')}</span> | <span>💰 ${job.salary || '면접 후 결정'}</span>
        </div>
        <div class="job-tags" style="margin-bottom: 2rem;">
            ${catTags}
            ${techTags}
        </div>
        <div class="modal-details">
            <h3>지원 자격 및 상세 내용</h3>
            <p style="margin-top: 1rem; line-height: 1.8;">
                본 공고는 <strong>${job.company}</strong>의 공식 채용 정보입니다.<br>
                직무 분야: ${job.matchedCategories.join(', ') || '미분류'}<br>
                마감일: ${job.deadline}
            </p>
        </div>
        <a href="${job.url}" class="apply-btn" target="_blank">
            ${job.platform === 'Saramin' ? '사람인' : '잡코리아'}에서 원본 공고 보기 / 지원하기
        </a>
    `;
    detailModal.style.display = 'flex';
}

closeModal.addEventListener('click', () => {
    detailModal.style.display = 'none';
});

detailModal.addEventListener('click', (e) => {
    if(e.target === detailModal) detailModal.style.display = 'none';
});

function applyFilters() {
    const searchTerm = searchInput.value.toLowerCase();
    const checkedExps = Array.from(expFilters).filter(cb => cb.checked).map(cb => cb.value);
    const selectedLocation = locationFilter.value;
    const isKodaOnly = kodaaFilter.checked; 
    const selectedDateMonth = dateFilter.value;
    const isShowExpired = showExpiredToggle.checked;

    const today = new Date();

    let filtered = ALL_JOBS.filter(job => {
        // 검색어: 제목, 회사명, 그리고 매칭된 직무 카테고리 포함 확인.
        // 회원사명으로 검색한 경우(구인현황 '공고 보기')에는 영문·괄호 병기 등
        // 표기가 다른 실제 공고도 함께 찾는다.
        const searchMember = searchTerm.trim()
            ? KODA_MEMBERS.find(member => normalizeCompanyName(member) === normalizeCompanyName(searchTerm))
            : null;
        const matchesSearch = job.title.toLowerCase().includes(searchTerm) ||
                              job.company.toLowerCase().includes(searchTerm) ||
                              job.matchedCategories.some(cat => cat.toLowerCase().includes(searchTerm)) ||
                              (!!searchMember && companyMatchesMember(job.company, searchMember));
                              
        let matchesExp = checkedExps.length === 0 || job.experience.some(exp => checkedExps.includes(exp));
        let matchesLoc = !selectedLocation || job.location.includes(selectedLocation);
        let matchesTech = !activeTechFilter || (job.matchedCategories && job.matchedCategories.includes(activeTechFilter));
        let matchesKoda = !isKodaOnly || job.isMember === true;

        // 게시 기간 필터링 로직
        let matchesDate = true;
        if (selectedDateMonth !== 'all') {
            const months = parseInt(selectedDateMonth);
            const postDate = new Date(job.posted_date);
            const cutoffDate = new Date();
            cutoffDate.setMonth(today.getMonth() - months);
            matchesDate = postDate >= cutoffDate;
        }

        return matchesSearch && matchesExp && matchesLoc && matchesTech && matchesKoda && matchesDate;
    });

    // 통계 계산은 필터링된 모든 공고(진행+마감)를 대상으로 함
    renderStatistics(filtered);

    // 리스트 표시는 토글 상태에 따라 마감 공고 제외 여부 결정
    if (!isShowExpired) {
        filtered = filtered.filter(job => getDaysLeft(job.deadline) !== '마감');
    }

    // 정렬: 인증 회원사 우선 노출
    filtered.sort((a, b) => {
        if (a.isMember && !b.isMember) return -1;
        if (!a.isMember && b.isMember) return 1;
        const sortMode = sortFilter.value;
        if (sortMode === 'deadline') {
            if (a.deadline === '상시채용') return 1;
            if (b.deadline === '상시채용') return -1;
            return new Date(a.deadline) - new Date(b.deadline);
        }
        return b.id - a.id; 
    });

    renderJobs(filtered);
}

searchInput.addEventListener('input', applyFilters);
expFilters.forEach(cb => cb.addEventListener('change', applyFilters));
locationFilter.addEventListener('change', applyFilters);
kodaaFilter.addEventListener('change', applyFilters);
sortFilter.addEventListener('change', applyFilters);
dateFilter.addEventListener('change', applyFilters);
showExpiredToggle.addEventListener('change', applyFilters);

techChips.forEach(chip => {
    chip.addEventListener('click', () => {
        const value = chip.dataset.value;
        
        techChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        
        activeTechFilter = value === "" ? null : value;
        
        applyFilters();
    });
});

loadData();
