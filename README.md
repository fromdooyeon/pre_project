# 편의점 신상모아

GS25 · CU · 세븐일레븐 · 이마트24의 신상품을 하루 두 번 모아 보여주고, 챗봇 "모아"가 내 입맛에 맞는 신상을 추천하는 모바일 우선 웹 서비스입니다.

- 개발 명세서: [편의점 신상모아 개발 명세서](https://claude.ai/artifact/Nhk6ziePAeP3qShPKPa4ep)
- 디자인 시스템: [편의점 신상모아 디자인 시스템](https://claude.ai/artifact/NU8bGb6hremqm98ZGX8NQz)
- 화면 시안: [편의점 신상모아 화면 시안](https://claude.ai/artifact/Bukd69yP5PCFf4uNnFi5rD)

## 구성

| 폴더 | 내용 |
| --- | --- |
| `web/` | Next.js(App Router, TypeScript) 사이트. 홈 · 상품 상세 · 주간 랭킹 · 검색 · 찜 · 입맛 챗봇 · 관리자(`/admin`) · API(`/api/events`, `/api/revalidate`) |
| `crawler/` | Python 수집기(표준 라이브러리만 사용). 4사 크롤러, 행사, 보도자료·인스타그램·스레드 언급, 상품 매칭, LLM 입맛 태깅·한 줄 요약, 인기 점수·TOP10·키워드 |
| `supabase/schema.sql` | PostgreSQL 스키마, 사이트용 읽기 전용 뷰, 행 단위 보안 |
| `supabase/ingest.sql` | 한국 PC 브라우저 수집기가 신상을 넣는 입구(`ingest_products`, 토큰 필요) |
| `collector/store_collector.js` | CU·세븐일레븐·이마트24 공식 사이트 신상 수집 스크립트 (매일 10:00·16:00, 운영자 PC의 Claude 데스크톱 앱 브라우저에서 실행) |
| `.github/workflows/` | `crawl.yml` 매일 10:00·16:00(KST) 자동 수집, `ci.yml` 테스트·타입 검사·빌드 |

## 바로 실행 (키 없이)

키를 하나도 넣지 않으면 사이트는 `web/data/sample.json`의 예시 데이터로 동작합니다.

```bash
cd web
npm install
npm run dev      # http://localhost:3000
npm test         # 입맛 추천 로직 테스트
```

```bash
python -m unittest discover -s crawler/tests -t .   # 수집기 테스트
python -m crawler.main --dry-run --run morning       # DB 없이 수집만 해보기
```

## 실제 서비스 연결 순서

1. **Supabase** 프로젝트를 만들고 SQL 편집기에서 `supabase/schema.sql`을 실행합니다.
2. **Vercel**에서 이 저장소를 가져오고 Root Directory를 `web`으로 지정한 뒤 환경변수를 넣습니다 (`web/.env.example` 참고).
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `REVALIDATE_SECRET`, `EVENTS_SALT`
3. **GitHub 저장소 Settings › Secrets and variables › Actions**에 수집기용 비밀값을 넣습니다.
   - 필수: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SITE_URL`(배포 주소), `REVALIDATE_SECRET`(Vercel과 같은 값)
   - 인스타그램 공식 계정 신상 수집(GS25): `IG_USER_ID`·`IG_ACCESS_TOKEN` — 우리 인스타그램 프로페셔널 계정 + 페이스북 페이지 + Meta 앱의 토큰. 읽을 계정은 `OFFICIAL_ACCOUNTS`(기본 `gs25=gs25_official`)
   - 선택: `ANTHROPIC_API_KEY`(입맛 태깅·한 줄 요약. 없으면 키워드 규칙으로 대체), `NAVER_CLIENT_ID`·`NAVER_CLIENT_SECRET`(뉴스 검색. 없으면 Google 뉴스 RSS), `IG_USER_ID`·`IG_ACCESS_TOKEN`(Meta 앱 심사 후), `THREADS_ACCESS_TOKEN`(키워드 검색 권한 승인 후), `SLACK_WEBHOOK_URL`(실패 알림)
4. Actions 탭에서 **crawl** 워크플로를 `dry_run`으로 한 번 수동 실행해 4사 수집이 되는지 확인합니다.

키나 비밀번호는 코드나 채팅에 붙여넣지 말고 위 설정 화면에만 넣어 주세요.

## 1주차 확인이 꼭 필요한 부분

이 코드는 개발 환경에서 편의점 사이트에 접속할 수 없는 상태로 작성했습니다. 아래는 실제 사이트에 맞춰 확인·수정해야 합니다.

- **4사 크롤러의 주소와 화면 구조** (`crawler/stores/*.py`의 `ENDPOINTS`, `IS_CARD`). 상품 카드에서 이름·가격·이미지를 뽑는 부분은 사이트 구조가 바뀌어도 버티도록 느슨하게 만들었지만, 목록 주소와 요청 값은 직접 확인해야 합니다.
- **GS25**는 웹 상품 목록이 브랜드 소개 페이지로 넘어가는 것을 확인했습니다. 웹 수집이 안 되면 관리자 화면에서 수집 방식을 "보도자료 · 공식 SNS"로 바꾸면 후보가 검수 큐로 들어옵니다.
- **GitHub Actions 서버는 해외에 있어** 일부 사이트가 막을 수 있습니다. 그럴 때는 같은 명령을 국내 소형 서버의 cron으로 돌리면 됩니다.
- **재고 확인 버튼**은 각 편의점 앱으로 가는 링크(`web/lib/stores.ts`의 `stockUrl`)입니다. 상품별 딥링크가 되는지 확인해 바꿔 주세요.

## 운영 원칙 (명세서 요약)

- robots.txt를 지키고, 요청 사이 2초 간격과 편의점별 요청 수 한도를 둡니다.
- 상품 이미지는 공식 홈페이지의 것을 쓰고 출처 링크를 함께 둡니다. 권리자 요청은 24시간 안에 관리자 화면에서 숨김 처리합니다.
- SNS 원문은 매칭·집계에만 쓰고 화면에 옮기지 않으며, 90일 뒤 본문을 지웁니다.
- 한 줄 요약은 원문 5어절 이상을 그대로 쓰지 않고 40자 이내로 새로 씁니다.
- 회원 정보를 받지 않습니다. 찜·입맛 답변은 브라우저에만 저장하고, 통계는 하루 단위 익명 해시로만 남깁니다.
- 상용 출시 전에 크롤링·이미지·상표 사용에 대해 법률 검토를 받습니다.
