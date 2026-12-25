# Aussie English App — ASO (App Store & Google Play) & SEO/AI Entity Playbook

**App ID (iOS)**: `id6809727032` (`https://apps.apple.com/au/app/aussie-english-all-students/id6809727032`)  
**Package ID (Android)**: `au.optiwealth.english` (`https://play.google.com/store/apps/details?id=au.optiwealth.english`)  
**Canonical Web Landing Page**: `https://acornwise.com.au/atar-english-guide`  
**Audit Date**: 2026-12-26 (Live Store Metadata Measured)

---

## 1. 실측 진단: 현재 스토어 등록 정보의 4가지 병목

| 항목 | 현재 상태 (Measured) | 문제점 | 해결 방법 |
| :--- | :--- | :--- | :--- |
| **앱 이름 (30자)** | 양 스토어 모두 `Aussie English: All Students` (28자) | 검색 1순위 필드인 Title에 **`NAPLAN`**, **`VCE`**, **`Writing`**, **`Vocab`**이 전혀 없음 ("All Students"는 검색량이 거의 없음) | `Aussie English: NAPLAN & VCE` (28자)로 변경해 핵심 검색어 2개를 Title에 직접 배치 |
| **브랜드/엔티티 분열** | Apple: `ACORNWORKS DIGITAL CONSULTING AUSTRALIA PTY LTD`<br>Google Play: `OptiWealth AU`<br>웹사이트: `AcornWork Digital Consulting Australia Pty Ltd` / `AcornWise` | Google·AI가 앱과 `acornwise.com.au`를 같은 브랜드로 인식하기 어려움. 양 스토어 설명 본문에 **`AcornWise`** / **`acornwise.com.au`**가 0회 등장 | 양 스토어 설명에 `AcornWise (acornwise.com.au)` 명시, 개발자 웹사이트 URL을 정규 주소(`https://acornwise.com.au/atar-english-guide`)로 통일, 웹사이트 JSON-LD `alternateName`으로 연결 |
| **Google Play 설명 빈약** | Google Play 본문 약 1,350자 (최대 4,000자 중 34%만 사용) | Google Play는 **Full Description 전체를 검색 인덱싱**함. VCE vocabulary / metalanguage / tone words / 100% Free / 180 prompts / /48 rubric 키워드가 크게 부족 | Apple과 동급 이상의 고밀도 3,200~3,600자 영문 설명으로 교체 |
| **리뷰·평점 수 부족** | Apple: 평점 5.0 (리뷰 **1건**)<br>Google Play: 평점 **미집계** | 앱스토어 검색 순위와 AI 추천 모두 일정 리뷰 수(최소 15~30건+)를 신뢰도 임계치로 활용 | 앱 내 네이티브 리뷰 요청(`SKStoreReviewController` / `Google Play In-App Review API`)을 "첫 NAPLAN AI 채점 직후" 또는 "7일 스트릭 달성 직후"에 트리거 |

---

## 2. Apple App Store Connect — 복붙용 최적화 문구 (글자 수 검증 완료)

> **주의**: App Store에서 `App Name`, `Subtitle`, `Keywords` 필드는 서로 중복 단어를 넣지 않아야 검색 커버리지가 극대화됩니다.

### ① App Name (최대 30자 → **28자**)
```text
Aussie English: NAPLAN & VCE
```

### ② Subtitle (최대 30자 → **28자**)
```text
Free Writing AI & ATAR Vocab
```
*(App Name + Subtitle 조합만으로 `NAPLAN writing`, `VCE vocab`, `ATAR vocab`, `Free writing AI`, `Aussie English` 검색 조합이 모두 자동 매칭됩니다.)*

### ③ Promotional Text (최대 170자 → **163자**, 앱 심사 없이 언제든 수정 가능)
```text
100% Free for Years 3–12! Snap a photo of handwritten NAPLAN essays for instant ACARA /48 AI grading, personalised model answers, and 3,650 VCE/ATAR vocab words.
```

### ④ Keywords Field (최대 100자, 쉼표 구분·공백 없음 → **99자**)
*(App Name의 `Aussie,English,NAPLAN,VCE`와 Subtitle의 `Free,Writing,AI,ATAR,Vocab`는 중복 제외)*
```text
practice,hsc,qce,wace,sace,essay,rubric,ocr,acara,metalanguage,tone,selective,scholarship,year3,5,7
```
*(참고: `year3,5,7` 대신 학년 검색보다 `grammar,reading`을 노리려면 아래 대안 사용 — **98자**)*
```text
practice,hsc,qce,wace,sace,essay,rubric,ocr,acara,metalanguage,tone,selective,reading,grammar,quiz
```

### ⑤ Marketing URL & Support URL
- **Marketing URL**: `https://acornwise.com.au/atar-english-guide` *(기존 `.html` 제거하여 캐노니컬과 100% 일치)*
- **Support URL**: `https://acornwise.com.au/contact.html`
- **Privacy Policy URL**: `https://acornwise.com.au/privacy-policy.html`

### ⑥ Apple App Store Description (복붙용, 약 2,950자)
```text
Snap a photo of your handwritten essay. Get instant NAPLAN Chief Examiner grading out of 48 in seconds — 100% Free!

Aussie English (by AcornWise) is the all-in-one Australian English, NAPLAN writing practice, and VCE/ATAR vocabulary companion built for Years 3–12 (NAPLAN, Selective Entry, Scholarship, VCE, HSC, QCE, WACE & SACE).

Whether you're preparing for Year 3, 5, 7, or 9 NAPLAN persuasive and narrative writing or building high-yield VCE English vocabulary, metalanguage, and tone words for Year 12 ATAR exams, spend just 15 minutes a day building real writing mastery and sharp analytical reasoning.

==================================
WHY AUSTRALIAN STUDENTS & PARENTS LOVE IT
==================================
• 100% FREE — No paid subscriptions or hidden paywalls
• SNAP & GRADE HANDWRITING (OCR) — Photograph 1 to 5 workbook pages and let AI Vision transcribe your handwritten essay automatically
• REAL ACARA RUBRIC SCORING — Scored out of 48 across all 10 NAPLAN criteria with instant Proficiency Band (Needs Additional Support, Developing, Strong, Exceeding)
• YOUR IDEAS, ELEVATED — Generates a personalised top-band Model Answer that keeps your exact characters, plot, and arguments rather than replacing them with a generic essay
• BUILT FOR YOUR YEAR LEVEL — Choose Year 3, 5, 7, or 9 once and work sequentially from Day 1 to completion, then restart a fresh round anytime

==================================
4 POWERFUL STUDY MODULES IN ONE APP
==================================

1. NAPLAN WRITING PRACTICE (Years 3, 5, 7 & 9)
• 180 curriculum-aligned Persuasive & Narrative prompts based on historical NAPLAN exam themes
• Multi-Page Handwriting Scanner (1–5 pages) powered by AI Vision OCR
• Detailed diagnostic feedback across all 10 ACARA criteria: Audience, Text Structure, Ideas, Genre Craft, Vocabulary, Cohesion, Paragraphing, Sentence Structure, Punctuation & Spelling
• Inline Examiner Marginal Notes & 3 High-Impact Growth Targets after every essay
• Automatic progress tracking & full saved Assessment History

2. VCE & ATAR DAILY VOCABULARY FLASHCARDS (3,650 WORDS)
• 3,650 high-yield academic words curated for VCE English, HSC, QCE, WACE, and SACE essays (10 new words daily across 365 days)
• Covers analytical verbs, Section C Argument Analysis tone words, rhetorical metalanguage, and thematic vocabulary
• Native Australian English pronunciation audio (TTS), definitions, etymology & contextual essay examples
• Weekly 20-item spaced-repetition milestone tests to lock in long-term exam recall

3. SELECTIVE ENTRY & SCHOLARSHIP VERBAL REASONING DRILLS
• 3,650 aptitude and analytical reasoning questions mirroring Australian Selective School & Scholarship exams
• Instant step-by-step explanations to sharpen inference, logic, and exam speed

4. SENIOR READING COMPREHENSION (435 PASSAGES)
• Daily curated Australian analytical passages mapped to Reading Texts, Crafting Texts, and Exploring Argument
• Inference, tone, and evidence-based comprehension quizzes for VCE, HSC, QCE, WACE & SACE

==================================
FREE COMPANION WEB RESOURCES BY ACORNWISE
==================================
Explore free browser-based NAPLAN writing timers, VCE English vocabulary lists & quizzes, and daily Python coding practice at acornwise.com.au.

==================================
DISCLAIMER & TRADEMARK NOTICE
==================================
NAPLAN® is a registered trademark of the Australian Curriculum, Assessment and Reporting Authority (ACARA). VCE, HSC, QCE, WACE, and SACE are trademarks or registered trademarks of their respective state curriculum authorities. Aussie English is independently developed by AcornWise (AcornWorks Digital Consulting Australia Pty Ltd) and is not affiliated with, approved by, or endorsed by ACARA or any state education department.
```

---

## 3. Google Play Console — 복붙용 최적화 문구 (글자 수 검증 완료)

> **핵심**: Google Play는 **App Name (30자)** + **Short Description (80자)** + **Full Description (최대 4,000자)** 전체를 Google 검색 및 Play 검색에 색인합니다. 특히 현재 1,350자 수준인 Full Description을 아래 3,300자 버전으로 교체하면 키워드 노출 폭이 크게 넓어집니다.

### ① App Name (최대 30자 → **28자**)
```text
Aussie English: NAPLAN & VCE
```

### ② Short Description (최대 80자 → **78자**)
```text
100% Free NAPLAN writing AI grading (OCR scan), VCE/ATAR vocab & reading Y3–12
```

### ③ Store Settings (Developer Contact)
- **Website**: `https://acornwise.com.au/atar-english-guide` *(기존 `.html` 제거)*
- **Email**: `info@acornwise.com.au`
- **Privacy Policy**: `https://acornwise.com.au/privacy-policy.html`
- **Developer Name 권장사항**: 현재 Google Play 개발자명이 `OptiWealth AU`로 표시되고 있습니다. Google Play Console (`Account details > Developer name`)에서 **`AcornWise`** 또는 **`AcornWorks Australia (AcornWise)`**로 통일할 수 있다면 Google Knowledge Graph와 AI 모델이 iOS·Android·`acornwise.com.au`를 단일 브랜드로 결합하는 데 큰 도움이 됩니다. *(변경 시 Play 정책상 본인 확인 재검토 여부를 확인 후 진행하세요.)*

### ④ Google Play Full Description (복붙용, 약 3,250자 / 최대 4,000자)
```text
Snap a photo of your handwritten NAPLAN essay and get instant AI rubric grading out of 48 — 100% Free!

Aussie English (by AcornWise) is an all-in-one Australian English, NAPLAN writing practice, and VCE/ATAR English vocabulary app built for school students from Year 3 to Year 12 across NAPLAN, Selective Entry, Scholarship exams, VCE, HSC, QCE, WACE, and SACE.

Spend 15 minutes a day building real persuasive and narrative writing fluency, high-yield VCE & ATAR academic vocabulary, verbal reasoning speed, and senior reading comprehension — with zero paid subscriptions or hidden paywalls.

WHY AUSTRALIAN STUDENTS & PARENTS CHOOSE AUSSIE ENGLISH
• 100% Free — No subscriptions, no paywalls, offline-first study database
• Snap & Grade Handwritten Essays (OCR Scanner) — Photograph 1 to 5 handwritten workbook pages and let AI Vision transcribe your writing automatically
• Official ACARA 10-Criterion NAPLAN Scoring — Instant score out of 48 with Proficiency Band (Needs Additional Support, Developing, Strong, Exceeding)
• Personalised Top-Band Model Answer — Upgrades YOUR exact characters, plot, and arguments into a high-band response instead of showing a generic essay
• Year-Level Progression — Select Year 3, 5, 7, or 9 and progress sequentially across 180 prompts with full saved Assessment History

4 CORE ENGLISH MODULES IN ONE APP

1. NAPLAN Writing Practice & Handwriting OCR (Years 3, 5, 7 & 9)
• 180 curriculum-aligned Persuasive and Narrative writing prompts modelled on past NAPLAN exam themes
• Multi-page handwriting scanner (1–5 workbook pages) for realistic paper-to-AI practice
• Diagnostic rubric breakdown across all 10 ACARA criteria: Audience, Text Structure, Ideas, Persuasive/Narrative Devices, Vocabulary, Cohesion, Paragraphing, Sentence Structure, Punctuation, and Spelling
• Inline examiner marginal notes plus 3 high-impact growth targets after every submission

2. VCE & ATAR Daily Vocabulary Flashcards (3,650 Words)
• 3,650 high-yield academic vocabulary words (10 words/day across a 365-day roadmap)
• Curated for VCE English (Section A Text Response, Section B Crafting Texts, Section C Argument Analysis), HSC, QCE, WACE, and SACE
• Includes analytical verbs, tone words, and rhetorical metalanguage with definitions, etymology, essay sentences, and Australian English pronunciation audio (TTS)
• Weekly 20-item spaced-repetition milestone tests to strengthen long-term exam memory

3. Selective School & Scholarship Verbal Reasoning Drills
• 3,650 verbal reasoning, analogy, inference, and logical deduction questions calibrated by year level
• Clear step-by-step rationales after every question to improve speed and accuracy

4. Senior Reading Comprehension Challenges
• 435 Australian analytical reading passages covering science, ethics, culture, and public debate
• Evidence-based tone, inference, and argument comprehension quizzes for Years 10–12

FREE COMPANION WEB TOOLS BY ACORNWISE
Visit acornwise.com.au for our free online NAPLAN 40-minute writing simulator, searchable VCE English vocabulary & metalanguage guide, and free daily Python coding practice for students.

DISCLAIMER
NAPLAN® is a registered trademark of ACARA. VCE, HSC, QCE, WACE, and SACE are trademarks of their respective Australian curriculum authorities. Aussie English is independently developed by AcornWise (AcornWorks Digital Consulting Australia Pty Ltd) and is not affiliated with or endorsed by ACARA, VCAA, NESA, QCAA, SCSA, or SACE.
```

---

## 4. 스크린샷 첫 3장 문구 최적화 (전환율 & AI/검색 신뢰도 상승)

앱스토어 검색 결과에서 사용자가 가장 먼저 보는 **스크린샷 1~3번 상단 캡션**에 핵심 검색어와 킬러 기능을 넣으세요:
1. **Screenshot 1**: `Snap Handwritten NAPLAN Essays` / `Instant ACARA /48 AI Grading (100% Free)`
2. **Screenshot 2**: `Personalised Top-Band Model Answer` / `Elevates YOUR Ideas + 10-Criterion Notes`
3. **Screenshot 3**: `3,650 VCE & ATAR Vocabulary Words` / `Australian Audio, Metalanguage & Tone Words`
4. **Screenshot 4**: `3,650 Verbal Reasoning Drills` / `Selective Entry & Scholarship Prep (Y3–12)`
5. **Screenshot 5**: `365-Day Offline Roadmap & Streaks` / `Weekly Spaced-Repetition Milestone Tests`

---

## 5. 초기 리뷰 확보 전략 (ASO + AI 추천 신뢰도 핵심)

현재 리뷰가 Apple 1건 / Google Play 0건 상태에서는 스토어 검색 상단 노출과 AI 추천이 모두 느립니다. **정책 위반 없이 합법적으로 리뷰를 20~50건까지 끌어올리는 가장 확실한 방법**:

1. **앱 내 네이티브 리뷰 프롬프트 타이밍 설계** (앱 다음 버전 `1.0.3`에 추가):
   - **트리거 A**: 학생/학부모가 **첫 번째 또는 두 번째 NAPLAN 손글씨 OCR AI 채점 결과를 받고 "Exceeding/Strong" 또는 개인화 모범답안을 확인한 직후** (`SKStoreReviewController.requestReview` / `Google Play ReviewManager`).
   - **트리거 B**: **3일 또는 7일 연속 학습 스트릭(Streak) 달성 직후**.
   - *(주의: 보상 제공·별점 유도 문구 금지 — OS 기본 팝업만 깔끔하게 호출)*
2. **기존 학원 학생·학부모 베타 피드백 활용**:
   - AcornWise 기존 수강생/학부모에게 무료 앱 체험을 안내하고, 솔직한 사용 후기를 남길 때 어떤 시험 준비에 썼는지(예: Year 5 NAPLAN, VCE English) 자연스럽게 적을 수 있도록 안내.
3. **리뷰 답변에 키워드 자연 포함 (개발자 답글)**:
   - 모든 리뷰에 48시간 내로 `AcornWise` 이름으로 정성스럽게 답글을 달아 앱 활성도 신호를 높입니다.
