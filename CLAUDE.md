# BUJA - 부동산 AI 투자분석 시스템

## 프로젝트 개요

실거래가 기반 부동산 투자 분석 플랫폼
- **Backend**: Node.js + Express + MongoDB
- **Mobile**: Flutter (iOS/Android)
- **Admin**: React (관리자 페이지)

## 핵심 기능

1. **아파트 실거래가 분석**: 국토교통부 API 연동
2. **AI 투자 분석**: OpenAI + Gemini 듀얼 AI 병렬 분석
3. **시세 예측**: 선형 회귀 기반 가격 예측
4. **정책 분석**: 부동산 정책/금리 동향 반영
5. **관심 목록**: 푸시 알림 연동

## 디렉토리 구조

```
BUJA/
├── backend/           # Express 백엔드 서버
│   ├── src/
│   │   ├── controllers/  # API 컨트롤러
│   │   ├── models/       # Mongoose 스키마
│   │   ├── routes/       # Express 라우터
│   │   ├── services/     # 비즈니스 로직
│   │   └── utils/        # 유틸리티
│   └── .env             # 환경 변수
├── admin/             # React 관리자 페이지
└── docs/              # PDCA 문서
    ├── 02-design/    # 설계 문서
    ├── 03-analysis/  # Gap 분석
    └── 04-report/    # 완료 보고서
```

## 코딩 규칙

### JavaScript/Node.js
- ES Modules 사용 (`import/export`)
- 비동기 처리는 `async/await` 사용
- 에러 처리는 `try/catch` + 로거 사용
- 환경 변수는 `dotenv` 사용

### 네이밍 규칙
- 파일: camelCase (`tradeSearch.js`)
- 클래스: PascalCase (`RealEstateAIAnalyzer`)
- 변수/함수: camelCase (`getApartmentTrades`)
- 상수: UPPER_SNAKE_CASE (`REGION_CODES`)

### API 응답 형식
```javascript
// 성공
{ success: true, data: {...} }

// 실패
{ success: false, message: "에러 메시지" }
```

## 주요 API 연동

| API | 용도 | 환경변수 |
|-----|------|----------|
| 국토교통부 | 실거래가 조회 | `MOLIT_API_KEY` |
| OpenAI | AI 분석 | `OPENAI_API_KEY` |
| Gemini | AI 분석 (병렬) | `GEMINI_API_KEY` |
| Kakao | 좌표/인프라 | `KAKAO_API_KEY` |
| Naver | 뉴스 검색 | `NAVER_CLIENT_ID/SECRET` |

## 자주 사용하는 명령어

```bash
# 백엔드 개발 서버
cd backend && npm run dev

# 백엔드 프로덕션
cd backend && npm start

# Flutter 앱 실행
flutter run

# 테스트
cd backend && npm test
```

## 주의사항

1. **API 키 보안**: `.env` 파일은 절대 커밋하지 않음
2. **MongoDB 연결**: 로컬 개발 시 MongoDB 실행 필요
3. **Rate Limiting**: 외부 API 호출 시 딜레이 적용
4. **캐싱**: 외부 데이터는 TTL 캐시 사용

## 최근 업데이트

- 2026-02: OpenAI + Gemini 듀얼 AI 병렬 분석 구현
- 2026-02: 정책/금리 뉴스 분석 추가
- 2026-02: 복합 아파트명 검색 로직 개선
