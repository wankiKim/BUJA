# 아파트 분석 기능 설계서

## 1. 기능 개요

### 목적
사용자가 입력한 아파트 또는 지역에 대한 부동산 투자 분석 정보를 제공합니다.

### 범위
- 아파트 검색 (텍스트 기반)
- 실거래가 데이터 분석
- AI 투자 점수 산출
- 가격 추이 차트
- 평형별 비교 분석
- 두 가지 분석 모드:
  - **아파트 분석**: 특정 아파트 단지 분석 (억원 단위)
  - **지역 분석**: 동/구 전체 아파트 평당 평균 분석 (만원/평 단위)

---

## 2. API 설계

### 2.1 아파트 분석

#### Endpoint
```
POST /api/analyze
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Request Body
```json
{
  "query": "천안 두정동 두정 SK VIEW",
  "selected_area": 84  // 선택사항: 특정 평형 지정
}
```

#### Response (Success - 아파트 분석)
```json
{
  "success": true,
  "data": {
    "analysisType": "apartment",
    "apartment_name": "두정SK뷰",
    "region": "충청남도 천안시 서북구 두정동",
    "gu": "서북구",
    "dong": "두정동",
    "available_areas": [59, 84, 114],

    "statistics": {
      "avg_price": 2.5,        // 억원
      "max_price": 3.2,
      "min_price": 2.0,
      "total_trades": 150
    },

    "investment_score": 75,
    "ai_report": "AI 분석 리포트 텍스트...",

    "recent_trades": [
      {
        "date": "2025-12-25",
        "price": 25000,         // 만원
        "pricePerPyeong": 2450.5,  // 만원/평
        "area": 84,
        "floor": 15
      }
    ],

    "area_comparison": [
      {
        "area": 59,
        "pyeong": 18,
        "count": 45,
        "avg_price": 2.1,       // 억원
        "recent_trades": [...]
      },
      {
        "area": 84,
        "pyeong": 25,
        "count": 80,
        "avg_price": 2.6,
        "recent_trades": [...]
      }
    ]
  }
}
```

#### Response (Success - 지역 분석)
```json
{
  "success": true,
  "data": {
    "analysisType": "region",
    "region": "충청남도 천안시 서북구 두정동",
    "gu": "서북구",
    "dong": "두정동",

    "statistics": {
      "avg_price": 2450.5,     // 만원/평
      "max_price": 3200.0,
      "min_price": 1800.0,
      "total_trades": 1250
    },

    "investment_score": 68,
    "ai_report": "AI 분석 리포트 텍스트...",

    "recent_trades": [
      {
        "date": "2025-12-25",
        "price": 28000,         // 만원
        "pricePerPyeong": 2680.5,  // 만원/평
        "area": 84,
        "floor": 15,
        "apartmentName": "두정SK뷰"
      }
    ],

    "area_comparison": null  // 지역 분석에서는 제공하지 않음
  }
}
```

#### Error Responses
- 400: 검색어 누락 또는 형식 오류
- 401: 인증 필요
- 404: 검색 결과 없음
- 500: 서버 오류

---

### 2.2 지역 목록 조회

#### Endpoint
```
GET /api/analyze/regions
```

#### Response (Success)
```json
{
  "success": true,
  "data": [
    {
      "sido": "충청남도",
      "sigungu": "천안시",
      "gu": "서북구",
      "dong": "두정동"
    }
  ]
}
```

---

## 3. 검색 알고리즘

### 3.1 검색 우선순위 전략

사용자 입력: "수원시 팔달구 수원역 푸르지오자이"

#### Phase 1: 지역 및 아파트 이름 추출
```javascript
query = "수원시 팔달구 수원역 푸르지오자이"

// 파싱 결과
{
  sido: "경기도",
  sigungu: "수원시",
  gu: "팔달구",
  dong: null,  // 명시되지 않음
  apartmentName: "수원역푸르지오자이"
}
```

#### Phase 2: 3단계 검색 전략

**Strategy 1**: 구 + 마지막 단어
```javascript
region = "팔달구"
lastWord = "푸르지오자이"
→ MongoDB 검색: 팔달구 내에서 "푸르지오자이" 포함
```

**Strategy 2**: 구 + 전체 아파트명
```javascript
region = "팔달구"
fullApartmentName = "수원역푸르지오자이"
→ MongoDB 검색: 팔달구 내에서 "수원역푸르지오자이" 포함
```

**Strategy 3**: 구 전체 (지역 분석)
```javascript
region = "팔달구"
apartmentName = null
→ 팔달구 전체 아파트의 평당 평균 분석
```

### 3.2 고급 검색 기능

#### 초성 검색
```
입력: "수원 ㅅㅇㅇㅍㄹㅈㅇㅈㅇ"
매칭: "수원역푸르지오자이"

// 초성 추출 함수
function getChosung(str) {
  const CHOSUNG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  return str.split('').map(char => {
    const code = char.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      return CHOSUNG[Math.floor((code - 0xAC00) / 588)];
    }
    return char;
  }).join('');
}
```

#### N-gram 검색
```
입력: "푸르지오"
2-gram: ["푸르", "르지", "지오"]
3-gram: ["푸르지", "르지오"]

매칭: "수원역푸르지오자이" (부분 일치)
```

#### 브랜드명 및 동의어 매칭
```javascript
// 브랜드명 데이터
const brandNames = {
  "레미안": ["아파트", "자이", "푸르지오"],
  "자이": ["Xi", "xi"],
  "힐스테이트": ["HILLSTATE"],
  // ...
};

// 동의어 매핑 (양방향)
const synonyms = {
  "레미안": "래미안",
  "래미안": "레미안",
  "Xi": "자이",
  "자이": "Xi"
};
```

#### 애칭 처리
```
입력: "수원 센트럴파크"
매칭: "화서역파크푸르지오" (센트럴파크 = 화서역파크푸르지오의 애칭)
```

---

## 4. 데이터 모델

### 4.1 Trade Model (실거래 데이터)

```javascript
{
  _id: ObjectId,
  sido: String,              // "경기도"
  sigungu: String,           // "수원시"
  gu: String,                // "팔달구"
  dong: String,              // "인계동"
  apartmentName: String,     // "수원역푸르지오자이"
  apartmentNameNormalized: String,  // 정규화된 이름 (검색용)
  chosung: String,           // 초성 (예: "ㅅㅇㅇㅍㄹㅈㅇㅈㅇ")
  ngrams: [String],          // 2-gram, 3-gram 배열

  date: Date,                // 거래일 (YYYY-MM-DD)
  price: Number,             // 거래가 (만원)
  area: Number,              // 전용면적 (㎡)
  floor: Number,             // 층
  buildYear: Number,         // 건축년도

  pricePerPyeong: Number,    // 평당 가격 (만원/평) = price / (area * 0.3025)

  createdAt: Date,
  updatedAt: Date
}
```

### 4.2 MongoDB 인덱스

```javascript
// 복합 인덱스
db.trades.createIndex({ gu: 1, apartmentNameNormalized: 1, date: -1 });
db.trades.createIndex({ gu: 1, dong: 1, date: -1 });
db.trades.createIndex({ chosung: 1 });
db.trades.createIndex({ ngrams: 1 });

// 단일 인덱스
db.trades.createIndex({ date: -1 });
db.trades.createIndex({ apartmentName: "text" });
```

---

## 5. AI 분석 로직

### 5.1 투자 점수 산출 (0-100점)

```javascript
function calculateInvestmentScore(trades, statistics) {
  let score = 50;  // 기본 점수

  // 1. 거래 활성도 (0-20점)
  const tradeActivity = Math.min(statistics.total_trades / 10, 20);
  score += tradeActivity;

  // 2. 가격 상승률 (0-30점)
  const priceGrowth = calculatePriceGrowth(trades);  // 최근 12개월 vs 이전 12개월
  score += Math.min(Math.max(priceGrowth * 3, -20), 30);

  // 3. 가격 안정성 (0-20점)
  const priceStability = calculatePriceStability(trades);  // 표준편차 기반
  score += priceStability;

  // 4. 거래량 추세 (0-10점)
  const volumeTrend = calculateVolumeTrend(trades);  // 최근 증가/감소 추세
  score += volumeTrend;

  // 5. 시장 비교 (0-20점)
  const marketComparison = compareToMarket(trades, region);  // 지역 평균 대비
  score += marketComparison;

  return Math.max(0, Math.min(100, Math.round(score)));
}
```

### 5.2 AI 리포트 생성

```javascript
async function generateAIReport(trades, statistics, investmentScore) {
  // OpenAI GPT-4를 사용하여 분석 리포트 생성
  const prompt = `
    다음 아파트 거래 데이터를 바탕으로 투자 분석 리포트를 작성해주세요:

    - 아파트: ${apartmentName}
    - 평균 거래가: ${statistics.avg_price}억원
    - 거래 건수: ${statistics.total_trades}건
    - 투자 점수: ${investmentScore}점

    최근 거래 추이:
    ${formatRecentTrades(trades)}

    다음 항목을 포함하여 300자 이내로 작성:
    1. 가격 추세 분석
    2. 투자 적정성
    3. 주의사항
  `;

  const response = await openai.chat.completions.create({
    model: "gpt-4",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 500
  });

  return response.choices[0].message.content;
}
```

---

## 6. 클라이언트 구현

### 6.1 모바일 앱 (Flutter)

#### 화면 구성

**SearchScreen** (`/mobile/lib/screens/search/search_screen.dart`)
- 검색창 (TextField)
- 최근 검색어 리스트
- 인기 검색어 리스트
- 검색 버튼

**AnalysisResultScreen** (`/mobile/lib/screens/analysis/analysis_result_screen.dart`)
- 투자 점수 카드 (그라데이션 배경)
- 주요 통계 (평균가, 최고가, 최저가, 거래건수)
- AI 분석 리포트
- 최근 거래 내역 (최대 10건)
- 차트 탭:
  - **가격 추이**: 월별 평균 가격 LineChart
  - **평형별 비교**: 평형별 평균 가격 BarChart (아파트 분석만)
- 관심단지 추가 버튼

#### API Service 메서드
```dart
Future<Map<String, dynamic>> analyzeApartment({
  required String query,
  int? selectedArea,
}) async {
  final response = await _dio.post('/analyze', data: {
    'query': query,
    if (selectedArea != null) 'selected_area': selectedArea,
  });
  return response.data;
}
```

#### 차트 구현

**가격 추이 차트** (`_buildPriceTrendChart`)
```dart
// 월별 데이터 집계
final monthlyData = _generateChartData(trades, usePerPyeong: isRegionAnalysis);

// 분석 타입에 따라 단위 분기
final unit = isRegionAnalysis ? '만원/평' : '억원';

// LineChart 표시
LineChart(
  LineChartData(
    titlesData: FlTitlesData(
      leftTitles: AxisTitles(
        sideTitles: SideTitles(
          getTitlesWidget: (value, meta) {
            return Text(isRegionAnalysis
              ? value.toStringAsFixed(0)
              : value.toStringAsFixed(1));
          }
        )
      )
    )
  )
)
```

**평형별 비교 차트** (`_buildAreaComparisonChart`)
```dart
// area_comparison 데이터 사용
final areaComparison = result['area_comparison'] as List;

// BarChart 표시
BarChart(
  BarChartData(
    barGroups: sortedAreas.map((area) {
      return BarChartGroupData(
        x: index,
        barRods: [
          BarChartRodData(
            toY: area['avg_price'],
            gradient: LinearGradient(...)
          )
        ]
      );
    }).toList()
  )
)
```

### 6.2 어드민 (React)

어드민에서는 아파트 분석 기능을 직접 사용하지 않음.
단, 사용자들의 분석 이력을 조회하는 기능은 추가 가능 (향후 구현).

---

## 7. 테스트 시나리오

### 7.1 아파트 분석

#### 정상 케이스
1. **전체 이름 매칭**
   - 입력: "천안 두정동 두정 SK VIEW"
   - 결과: 두정SK뷰 분석 결과 반환

2. **마지막 단어 매칭**
   - 입력: "수원 팔달구 푸르지오자이"
   - 결과: 수원역푸르지오자이 분석 결과 반환

3. **초성 검색**
   - 입력: "수원 ㅅㅇㅇㅍㄹㅈㅇㅈㅇ"
   - 결과: 수원역푸르지오자이 분석 결과 반환

4. **동의어 매칭**
   - 입력: "광명 레미안"
   - 결과: 철산래미안자이 분석 결과 반환

#### 지역 분석 케이스
1. **구 단위 검색**
   - 입력: "수원시 팔달구"
   - 결과: 팔달구 전체 아파트의 평당 평균 분석

2. **동 단위 검색**
   - 입력: "천안 두정동"
   - 결과: 두정동 전체 아파트의 평당 평균 분석

#### 에러 케이스
1. **검색어 없음**
   - 입력: ""
   - 결과: 400 에러

2. **검색 결과 없음**
   - 입력: "존재하지않는아파트"
   - 결과: 404 에러

3. **인증 없음**
   - 헤더: Authorization 없음
   - 결과: 401 에러

---

## 8. 성능 최적화

### 8.1 MongoDB 쿼리 최적화

```javascript
// 인덱스 활용
db.trades.find({
  gu: "팔달구",
  apartmentNameNormalized: /푸르지오자이/
}).sort({ date: -1 }).limit(500);

// 집계 파이프라인 사용
db.trades.aggregate([
  { $match: { gu: "팔달구" } },
  { $sort: { date: -1 } },
  { $limit: 1000 },
  { $group: {
    _id: "$area",
    avg_price: { $avg: "$price" },
    count: { $sum: 1 }
  }}
]);
```

### 8.2 캐싱 전략

```javascript
// Redis 캐싱 (선택적)
const cacheKey = `analyze:${query}:${selectedArea}`;
const cached = await redis.get(cacheKey);

if (cached) {
  return JSON.parse(cached);
}

// 분석 수행
const result = await performAnalysis(query, selectedArea);

// 캐시 저장 (5분)
await redis.setex(cacheKey, 300, JSON.stringify(result));
```

---

## 9. 구현 체크리스트

### 백엔드 (기본)
- [x] Trade 모델 정의
- [x] 아파트 분석 API
- [x] 지역 목록 API
- [x] 3단계 검색 알고리즘
- [x] 초성 검색
- [x] N-gram 검색
- [x] 브랜드명/동의어 매칭
- [x] AI 투자 점수 산출
- [x] AI 리포트 생성 (OpenAI)
- [x] 평당 가격 계산
- [x] MongoDB 인덱스 생성
- [x] 두 가지 분석 모드 (아파트/지역)
- [x] 평형별 비교 데이터 생성

### 백엔드 (v2.0 신규)
- [x] 듀얼 AI 분석 (OpenAI + Gemini)
- [x] AI 점수 평균화 및 의견 통합
- [x] 시세 예측 (선형 회귀)
- [x] 평당 시세 비교 (백분위)
- [x] 정책/금리 뉴스 분석
- [x] 다중 아파트 선택 기능
- [x] 분석 결과 캐싱 (MongoDB TTL)
- [x] 크론잡 자동 데이터 수집

### 모바일 앱 (기본)
- [x] SearchScreen
- [x] AnalysisResultScreen
- [x] ApiService (analyzeApartment)
- [x] 가격 추이 차트 (월별 집계)
- [x] 평형별 비교 차트 (TabBar)
- [x] 분석 타입별 단위 처리 (억원/만원/평)
- [x] 최근 검색어 저장
- [x] 관심단지 추가 기능

### 모바일 앱 (v2.0 신규)
- [x] 시세 예측 UI (예상 시세 카드)
- [x] 평당 비교 UI (백분위 게이지)
- [x] 정책 뉴스 UI (ExpansionTile)
- [x] AI 개별 점수 UI (탭별 분석)
- [x] 아파트 선택 다이얼로그

---

## 10. 신규 기능 (v2.0 - 2026-02)

### 10.1 듀얼 AI 병렬 분석

OpenAI와 Google Gemini를 동시에 호출하여 분석 신뢰도를 향상시킵니다.

```javascript
// 병렬 호출
const [openaiResult, geminiResult] = await Promise.all([
  analyzeWithOpenAI(prompt),
  analyzeWithGemini(prompt),
]);

// 점수 평균화
const averageScore = Math.round(
  (openaiResult.score + geminiResult.score) / 2
);
```

#### AI 모델
| Provider | Model | 용도 |
|----------|-------|------|
| OpenAI | gpt-4o-mini | 주 분석 |
| Google | gemini-2.5-flash | 보조 분석 |

#### Response 필드
```json
{
  "ai_details": [
    { "provider": "OpenAI GPT-4o-mini", "score": 87 },
    { "provider": "Google Gemini 2.5 Flash", "score": 83 }
  ]
}
```

---

### 10.2 시세 예측

최근 3개월 거래 데이터를 기반으로 선형 회귀를 사용해 현재 시세를 예측합니다.

```javascript
// 선형 회귀 계산
const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
const intercept = (sumY - slope * sumX) / n;
const predictedPrice = slope * n + intercept;
```

#### Response 필드
```json
{
  "price_prediction": {
    "predicted_price": 5.4,      // 예측 시세 (억원)
    "min_predicted": 5.2,        // 최소 예측값
    "max_predicted": 5.6,        // 최대 예측값
    "confidence": "높음",        // 신뢰도 (높음/보통/낮음)
    "recent_trade_count": 12,    // 기반 거래 수
    "trend": "상승"              // 추세 (상승/하락/보합)
  }
}
```

---

### 10.3 평당 시세 비교

대상 아파트의 평당 시세를 지역 내 다른 아파트와 비교합니다.

```javascript
// 백분위 계산
const percentile = sortedPrices.findIndex(p => p >= targetPrice)
  / sortedPrices.length * 100;

// 평가 결정
let evaluation = '적정';
if (percentile < 30) evaluation = '저평가';
else if (percentile > 70) evaluation = '고평가';
```

#### Response 필드
```json
{
  "price_comparison": {
    "target_price_per_pyeong": 1580,    // 대상 평당가 (만원)
    "region_avg_per_pyeong": 1520,      // 지역 평균 평당가
    "percentile": 65,                    // 백분위 (0-100)
    "comparison_rate": 3.9,              // 지역 평균 대비 (%)
    "evaluation": "적정",                // 평가 (저평가/적정/고평가)
    "region_min": 1200,                  // 지역 최저 평당가
    "region_max": 2100                   // 지역 최고 평당가
  }
}
```

---

### 10.4 정책/금리 뉴스 분석

부동산 정책 및 금리 동향을 네이버 뉴스 API로 수집하여 AI 분석에 반영합니다.

```javascript
// 뉴스 카테고리
const categories = {
  policy: '부동산 정책',        // 정부 정책
  interest_rate: '기준금리',    // 금리 동향
  regulations: '부동산 규제'    // LTV, DTI 등
};
```

#### Response 필드
```json
{
  "policy_news": {
    "policy": "• 수원특례시, 재개발 30곳 선정...",
    "interest_rate": "• 기준금리 동결, 시장 관망세...",
    "regulations": "• LTV 완화 검토, 대출 한도..."
  }
}
```

#### 캐싱
- TTL: 6시간 (정책은 자주 바뀌지 않음)

---

### 10.5 다중 아파트 선택

검색 결과가 여러 아파트인 경우, 사용자에게 선택 옵션을 제공합니다.

#### 트리거 조건
- 검색 결과 아파트가 2개 이상
- 특정 아파트명을 지정하지 않음
- "지역" 키워드가 포함되지 않음

#### Response (선택 필요)
```json
{
  "success": true,
  "selection_required": true,
  "message": "'수원 힐스테이트'에서 3개 아파트를 찾았습니다.",
  "available_apartments": [
    {
      "name": "힐스테이트푸르지오수원",
      "dong": "이의동",
      "count": 45,
      "recent_price": 8.5,
      "recent_area": 84,
      "pyeong": 25
    },
    {
      "name": "힐스테이트광교산",
      "dong": "하동",
      "count": 32,
      "recent_price": 7.2,
      "recent_area": 59,
      "pyeong": 18
    }
  ],
  "query": "수원 힐스테이트",
  "total_trades": 150
}
```

#### Flutter UI 처리
```dart
if (response['selection_required'] == true) {
  // 아파트 선택 다이얼로그 표시
  showApartmentSelectionDialog(response['available_apartments']);
}
```

---

### 10.6 종합 Response 스키마 (v2.0)

```json
{
  "success": true,
  "data": {
    // 기본 정보
    "apartment_name": "광교푸르지오",
    "region": "수원",
    "analysisType": "apartment",
    "main_area": 84,
    "available_areas": [...],

    // 통계
    "statistics": {
      "avg_price": 5.2,
      "max_price": 6.0,
      "min_price": 4.5,
      "total_trades": 45,
      "volatility": 8.5,
      "price_trend": "상승세",
      "unit": "억원"
    },

    // 🆕 시세 예측
    "price_prediction": {
      "predicted_price": 5.4,
      "trend": "상승",
      "confidence": "높음"
    },

    // 🆕 평당 비교
    "price_comparison": {
      "target_price_per_pyeong": 1580,
      "evaluation": "적정",
      "percentile": 65
    },

    // AI 분석
    "investment_score": 85,
    "ai_report": "## 종합 투자 분석...",

    // 🆕 AI 개별 점수
    "ai_details": [
      { "provider": "OpenAI GPT-4o-mini", "score": 87 },
      { "provider": "Google Gemini 2.5 Flash", "score": 83 }
    ],

    // 🆕 정책 뉴스
    "policy_news": {
      "policy": "...",
      "interest_rate": "...",
      "regulations": "..."
    },

    // 차트 데이터
    "infra_chart": {...},
    "pop_chart": {...},
    "area_comparison": [...],
    "recent_trades": [...]
  }
}
```

---

## 11. 개선 사항

### 현재 이슈
없음 - 모든 주요 기능 구현 완료

### 향후 개선
1. **검색 자동완성**
   - 지역 목록 API를 활용한 자동완성 기능

2. **비교 분석**
   - 여러 아파트를 동시에 비교하는 기능

3. **알림 설정**
   - 관심 아파트의 가격 변동 알림

4. **상세 차트**
   - 층별 가격 분포
   - 면적별 가격 추이
   - 거래량 차트

5. ~~캐싱 도입~~ ✅ 완료
   - MongoDB TTL 캐시 구현

6. ~~ML 모델 개선~~ ✅ 완료
   - 듀얼 AI 분석 구현
   - 시세 예측 모델 추가
