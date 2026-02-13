# BUJA - 부동산 AI 투자분석 플랫폼

실거래가 데이터 기반 부동산 AI 투자분석 플랫폼입니다. 국토교통부 실거래가 API와 OpenAI + Gemini 듀얼 AI를 활용하여 아파트 투자 리포트를 생성합니다.

## 주요 기능

### 아파트 AI 투자분석
- 국토교통부 실거래가 데이터 자동 수집 (전국 253개 지역, 22만건+)
- OpenAI GPT + Google Gemini 듀얼 AI 병렬 분석
- 선형 회귀 기반 시세 예측
- 카카오 API 주변 인프라(교통/학군/편의시설) 분석
- 네이버 뉴스 부동산 정책/금리 동향 반영
- 행정안전부 인구통계 분석

### 회원 등급 시스템
| 등급 | 일일 검색 | 월 요금 |
|------|-----------|---------|
| Free | 10회 | 무료 |
| Gold | 30회 | 3,000원 |
| VIP | 100회 | 10,000원 |

- Apple/Google 인앱 결제 연동
- 원자적 쿼터 관리 (race condition 방지)

### 관심단지 & 알림
- 관심 아파트 등록 및 가격 변동 알림
- Firebase Cloud Messaging 푸시 알림
- 인기검색어 / 최근검색 기록

### 관리자 (Admin)
- 대시보드 (통계, 사용자, 매출)
- 회원/등급/결제 관리
- 푸시 알림 발송 (전체/타겟팅)
- 실거래 데이터 수집 관리

## 기술 스택

| 영역 | 기술 |
|------|------|
| **Backend** | Node.js 20, Express.js, MongoDB (Mongoose), JWT |
| **Mobile** | Flutter 3 (Dart), Provider, Dio, fl_chart, flutter_map |
| **Admin** | React 18, Vite, Material-UI, Zustand |
| **AI** | OpenAI GPT-4o-mini, Google Gemini |
| **인프라** | Docker, Docker Compose, GitHub Actions CI/CD |
| **외부 API** | 국토교통부, 카카오, 네이버, 행정안전부, Firebase |

## 프로젝트 구조

```
BUJA/
├── backend/                  # Node.js Express 서버
│   ├── src/
│   │   ├── config/           # DB, Firebase 설정
│   │   ├── controllers/      # API 컨트롤러 (7개)
│   │   ├── middleware/       # auth, quota, validation, sanitize
│   │   ├── models/           # Mongoose 스키마 (11개)
│   │   │   ├── Trade.js          # 실거래 데이터
│   │   │   ├── User.js           # 사용자 (등급 포함)
│   │   │   ├── RegionCode.js     # 지역코드 (302개)
│   │   │   ├── AppConfig.js      # 동적 설정
│   │   │   ├── AnalysisCache.js  # 분석 결과 캐시
│   │   │   ├── Watchlist.js      # 관심단지
│   │   │   ├── SearchLog.js      # 검색 기록
│   │   │   ├── Payment.js        # 결제 내역
│   │   │   └── DailyUsage.js     # 일일 사용량
│   │   ├── routes/           # Express 라우터 (8개)
│   │   ├── services/         # 비즈니스 로직
│   │   │   ├── aiAnalyzer.js     # 듀얼 AI 분석기
│   │   │   ├── tradeSearch.js    # 실거래 검색
│   │   │   ├── tradeCollector.js # 자동 수집 스케줄러
│   │   │   ├── cronJobs.js       # 크론잡 (5개)
│   │   │   └── molitAPI.js       # 국토부 API 연동
│   │   ├── scripts/          # 일회성 스크립트
│   │   ├── tests/            # Jest 테스트
│   │   └── server.js         # 앱 엔트리포인트
│   └── Dockerfile
├── mobile/                   # Flutter 앱
│   └── lib/
│       ├── screens/          # 13개 화면
│       │   ├── analysis/         # 분석 결과
│       │   ├── auth/             # 로그인/회원가입/비밀번호
│       │   ├── compare/          # 아파트 비교
│       │   ├── home/             # 메인 화면
│       │   ├── map/              # 지도 뷰 (flutter_map)
│       │   ├── search/           # 검색
│       │   ├── watchlist/        # 관심단지
│       │   ├── subscription/     # 구독/결제
│       │   └── ...
│       ├── providers/        # 상태관리 (auth, theme, subscription)
│       ├── services/         # API, 푸시, 스토리지
│       └── main.dart
├── admin/                    # React 관리자 페이지
│   └── src/
│       ├── pages/            # Dashboard, Users, Payments, Push 등
│       ├── components/       # Layout
│       ├── services/         # API 클라이언트
│       └── store/            # Zustand 상태관리
├── docker-compose.yml        # MongoDB + Backend + Admin + 자동백업
└── .github/workflows/ci.yml  # CI/CD 파이프라인
```

## 시작하기

### 사전 요구사항
- Node.js 20+
- MongoDB 7+ (또는 Docker)
- Flutter SDK 3.0+ (모바일 앱)

### 1. MongoDB 실행

```bash
docker run -d --name buja-mongo -p 27017:27017 -v buja-mongo-data:/data/db mongo:7
```

### 2. 백엔드 설정

```bash
cd backend
npm install

# 환경 변수 설정
cp .env.example .env
# .env 파일에 API 키 입력 (아래 환경 변수 참조)

# 초기 데이터 시딩
node src/scripts/seedRegionCodes.js    # 지역코드 302개
node src/scripts/seedAppConfig.js      # 브랜드/동의어 설정

# 개발 서버 실행
npm run dev
```

### 3. 모바일 앱 실행

```bash
cd mobile
flutter pub get
cd ios && pod install && cd ..
flutter run
```

### 4. 관리자 페이지 실행

```bash
cd admin
npm install
npm run dev    # http://localhost:5173
```

### Docker Compose로 전체 실행

```bash
docker-compose up -d
# Backend: http://localhost:3000
# Admin:   http://localhost:8080
# MongoDB: localhost:27017
```

## 환경 변수

| 변수 | 필수 | 설명 |
|------|------|------|
| `MONGODB_URI` | O | MongoDB 연결 문자열 |
| `JWT_SECRET` | O | JWT 서명 키 |
| `JWT_REFRESH_SECRET` | O | Refresh Token 서명 키 |
| `MOLIT_API_KEY` | O | 국토교통부 실거래가 API 키 |
| `OPENAI_API_KEY` | O | OpenAI API 키 |
| `GEMINI_API_KEY` | - | Google Gemini API 키 (듀얼 AI) |
| `KAKAO_API_KEY` | - | 카카오 REST API 키 (인프라 분석) |
| `KAKAO_JS_KEY` | - | 카카오 JavaScript 키 (지도) |
| `NAVER_CLIENT_ID` | - | 네이버 뉴스 API Client ID |
| `NAVER_CLIENT_SECRET` | - | 네이버 뉴스 API Client Secret |
| `POPULATION_API_KEY` | - | 행정안전부 인구통계 API 키 |
| `FIREBASE_PROJECT_ID` | - | Firebase 프로젝트 ID (푸시) |
| `FIREBASE_CLIENT_EMAIL` | - | Firebase 서비스 계정 이메일 |
| `FIREBASE_PRIVATE_KEY` | - | Firebase 서비스 계정 키 |
| `ENABLE_SCHEDULER` | - | 데이터 수집 스케줄러 (`false`로 비활성화) |
| `ENABLE_CRON_JOBS` | - | 크론잡 (`false`로 비활성화) |

## API 엔드포인트

모든 API는 `/api/v1/*` (버전 명시) 및 `/api/*` (하위 호환) 경로를 지원합니다.

### 인증 (`/api/auth`)
| Method | Path | 설명 | 인증 |
|--------|------|------|------|
| POST | `/register` | 회원가입 | - |
| POST | `/login` | 로그인 | - |
| POST | `/refresh` | 토큰 갱신 | - |
| POST | `/logout` | 로그아웃 | O |
| GET | `/me` | 내 정보 | O |
| PUT | `/me` | 프로필 수정 | O |
| PUT | `/me/password` | 비밀번호 변경 | O |
| POST | `/forgot-password` | 비밀번호 재설정 요청 | - |
| POST | `/reset-password` | 비밀번호 재설정 | - |

### 분석 (`/api/analyze`)
| Method | Path | 설명 | 인증 |
|--------|------|------|------|
| POST | `/` | 아파트 AI 투자분석 | O (쿼터) |
| GET | `/regions` | 지역 목록 | - |

### 관심단지 (`/api/watchlist`)
| Method | Path | 설명 | 인증 |
|--------|------|------|------|
| GET | `/` | 목록 조회 | O |
| GET | `/check` | 등록 여부 확인 | O |
| POST | `/` | 추가 | O |
| PUT | `/:id` | 수정 | O |
| DELETE | `/:id` | 삭제 | O |

### 검색 (`/api/search`)
| Method | Path | 설명 | 인증 |
|--------|------|------|------|
| GET | `/popular` | 인기검색어 | - |
| GET | `/recent` | 최근 검색 | O |
| DELETE | `/recent` | 검색 기록 삭제 | O |

### 구독 (`/api/subscription`)
| Method | Path | 설명 | 인증 |
|--------|------|------|------|
| POST | `/verify` | 인앱 결제 검증 | O |
| GET | `/status` | 구독 상태 | O |
| POST | `/restore` | 구독 복원 | O |
| POST | `/webhook/apple` | Apple 웹훅 | - |
| POST | `/webhook/google` | Google 웹훅 | - |

### 관리자 (`/api/admin`) - admin/superadmin 전용
| Method | Path | 설명 |
|--------|------|------|
| GET | `/stats/dashboard` | 대시보드 통계 |
| GET | `/stats/subscriptions` | 구독 통계 |
| GET | `/users` | 회원 목록 (페이지네이션) |
| PUT | `/users/:id/tier` | 등급 변경 |
| POST | `/push/send-all` | 전체 푸시 발송 |
| POST | `/push/send` | 타겟 푸시 발송 |
| GET | `/data/stats` | 수집 데이터 통계 |
| POST | `/data/collect` | 실거래 데이터 수집 |

### 헬스 체크
```
GET /health
```

## 자동 데이터 수집

백엔드 서버에 내장된 스케줄러가 실거래 데이터를 자동 수집합니다.

| 크론잡 | 스케줄 | 설명 |
|--------|--------|------|
| 실거래 수집 | 매시간 30분 | 과거 데이터 3개월씩 수집 (최대 10년) |
| 인기지역 업데이트 | 매일 02:00 | 인기 지역 최신 데이터 갱신 |
| 캐시 통계 | 매일 09:00 | 분석 캐시 현황 로깅 |
| 헬스 체크 | 매시간 | DB 연결 및 서버 상태 확인 |
| 구독 만료 처리 | 매일 00:30 | 만료된 구독 자동 다운그레이드 |

수집 진행률은 `AppConfig.tradeCollectionOffset`으로 추적되며, 과거 데이터 수집 완료 후 최신 3개월 리프레시 모드로 전환됩니다.

## 보안

- Helmet (보안 HTTP 헤더)
- Rate Limiting (API 요청 제한, 로그인 브루트포스 방지)
- JWT 인증 (Access Token + Refresh Token)
- bcrypt 비밀번호 해싱
- Joi 입력 검증
- XSS 방어 (sanitize 미들웨어)
- NoSQL Injection 방지 (regex escape)
- CORS 설정
- 민감 정보 로그 마스킹

## 테스트

```bash
cd backend
npm test
```

Jest 기반 테스트 (sanitize, quota, validation).

## CI/CD

GitHub Actions로 자동화:
1. **Backend Tests** - Jest 테스트 + ESLint
2. **Admin Build** - Vite 빌드 검증
3. **Docker Build** - main 브랜치 머지 시 Docker 이미지 빌드

## 라이선스

MIT License
