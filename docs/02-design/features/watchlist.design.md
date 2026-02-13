# 관심단지 관리 기능 설계서

## 1. 기능 개요

### 목적
사용자가 관심 있는 아파트 단지를 저장하고 관리하며, 가격 변동 시 알림을 받을 수 있도록 합니다.

### 범위
- 관심단지 추가 (아파트 분석 결과에서)
- 관심단지 목록 조회
- 관심단지 상세 정보
- 관심단지 수정 (알림 설정)
- 관심단지 삭제
- 가격 알림 설정

---

## 2. API 설계

### 2.1 관심단지 목록 조회

#### Endpoint
```
GET /api/watchlist
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Response (Success)
```json
{
  "success": true,
  "data": [
    {
      "_id": "watchlist_id",
      "user": "user_id",
      "apartmentName": "두정SK뷰",
      "region": "충청남도 천안시 서북구 두정동",
      "area": 84,
      "alertEnabled": true,
      "thresholdPrice": 28000,
      "createdAt": "2025-12-01T00:00:00.000Z",
      "updatedAt": "2025-12-25T00:00:00.000Z"
    }
  ]
}
```

---

### 2.2 관심단지 추가

#### Endpoint
```
POST /api/watchlist
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Request Body
```json
{
  "apartmentName": "두정SK뷰",
  "region": "충청남도 천안시 서북구 두정동",
  "area": 84,
  "thresholdPrice": 28000
}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "관심단지에 추가되었습니다",
  "data": {
    "_id": "watchlist_id",
    "user": "user_id",
    "apartmentName": "두정SK뷰",
    "region": "충청남도 천안시 서북구 두정동",
    "area": 84,
    "alertEnabled": true,
    "thresholdPrice": 28000,
    "createdAt": "2025-12-25T00:00:00.000Z"
  }
}
```

#### Validation Rules
- apartmentName: 필수, 최소 2자
- region: 필수
- area: 선택사항, 양수
- thresholdPrice: 선택사항, 양수

#### Error Responses
- 400: 필수 필드 누락
- 401: 인증 필요
- 409: 이미 관심단지에 등록됨
- 500: 서버 오류

---

### 2.3 관심단지 수정

#### Endpoint
```
PUT /api/watchlist/:id
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Request Body
```json
{
  "alertEnabled": false,
  "thresholdPrice": 30000
}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "관심단지가 수정되었습니다",
  "data": {
    "_id": "watchlist_id",
    "alertEnabled": false,
    "thresholdPrice": 30000,
    "updatedAt": "2025-12-26T00:00:00.000Z"
  }
}
```

#### Error Responses
- 400: 잘못된 요청
- 401: 인증 필요
- 403: 권한 없음 (다른 사용자의 관심단지)
- 404: 관심단지를 찾을 수 없음
- 500: 서버 오류

---

### 2.4 관심단지 삭제

#### Endpoint
```
DELETE /api/watchlist/:id
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "관심단지가 삭제되었습니다"
}
```

#### Error Responses
- 401: 인증 필요
- 403: 권한 없음
- 404: 관심단지를 찾을 수 없음
- 500: 서버 오류

---

## 3. 데이터 모델

### 3.1 Watchlist Model

```javascript
{
  _id: ObjectId,
  user: ObjectId (ref: 'User', required),
  apartmentName: String (required),
  region: String (required),
  area: Number (optional),
  alertEnabled: Boolean (default: true),
  thresholdPrice: Number (optional),
  createdAt: Date,
  updatedAt: Date
}
```

### 3.2 인덱스

```javascript
// 사용자별 조회 최적화
db.watchlists.createIndex({ user: 1, createdAt: -1 });

// 알림 발송용 (가격 변동 감지)
db.watchlists.createIndex({ alertEnabled: 1, apartmentName: 1 });

// 중복 방지
db.watchlists.createIndex({ user: 1, apartmentName: 1, area: 1 }, { unique: true });
```

---

## 4. 클라이언트 구현

### 4.1 모바일 앱 (Flutter)

#### 화면 구성

**WatchlistScreen** (`/mobile/lib/screens/watchlist/watchlist_screen.dart`)
- AppBar: 제목 "관심단지", 새로고침 버튼
- 관심단지 목록 (ListView)
  - 각 항목:
    - 아파트 이름 (제목)
    - 지역 (부제목)
    - 평형 (badge)
    - 알림 활성화 상태 (아이콘)
    - 설정 목표가 (텍스트)
    - 삭제 버튼 (trailing)
- Empty state: "관심단지가 없습니다" 메시지

**WatchlistDetailScreen** (`/mobile/lib/screens/watchlist/watchlist_detail_screen.dart`)
- 아파트 정보 표시
- 알림 설정 토글
- 목표가 설정 (TextField)
- 저장 버튼

**AnalysisResultScreen**
- 관심단지 추가 버튼 (AppBar actions)
- 버튼 클릭 시 API 호출하여 추가

#### API Service 메서드
```dart
// 목록 조회
Future<List<dynamic>> getWatchlist() async {
  final response = await _dio.get('/watchlist');
  return response.data['data'];
}

// 추가
Future<Map<String, dynamic>> addWatchlist({
  required String apartmentName,
  required String region,
  int? area,
  int? thresholdPrice,
}) async {
  final response = await _dio.post('/watchlist', data: {
    'apartmentName': apartmentName,
    'region': region,
    'area': area,
    'thresholdPrice': thresholdPrice,
  });
  return response.data;
}

// 수정
Future<Map<String, dynamic>> updateWatchlist({
  required String id,
  bool? alertEnabled,
  int? thresholdPrice,
}) async {
  final response = await _dio.put('/watchlist/$id', data: {
    if (alertEnabled != null) 'alertEnabled': alertEnabled,
    if (thresholdPrice != null) 'thresholdPrice': thresholdPrice,
  });
  return response.data;
}

// 삭제
Future<void> deleteWatchlist(String id) async {
  await _dio.delete('/watchlist/$id');
}
```

### 4.2 어드민 (React)

#### 페이지 구성

**Watchlists** (`/admin/src/pages/Watchlists.jsx`)
- 전체 사용자의 관심단지 목록
- 필터링 (사용자별, 아파트별)
- 통계 표시 (총 관심단지 수, 알림 활성화 수)

#### API Service
```javascript
export const watchlistAPI = {
  getAll: (params) => api.get('/admin/watchlists', { params }),
};
```

---

## 5. 비즈니스 로직

### 5.1 관심단지 추가 시 중복 체크

```javascript
// 동일 사용자 + 동일 아파트 + 동일 평형 = 중복
const existing = await Watchlist.findOne({
  user: userId,
  apartmentName: apartmentName,
  area: area || null,
});

if (existing) {
  throw new ApiError(409, '이미 관심단지에 등록되어 있습니다');
}
```

### 5.2 가격 알림 발송 로직

```javascript
// 스케줄러 (매일 1회 실행)
async function checkPriceChanges() {
  // 알림 활성화된 관심단지 조회
  const watchlists = await Watchlist.find({ alertEnabled: true });

  for (const watchlist of watchlists) {
    // 최근 거래가 조회
    const recentTrade = await Trade.findOne({
      apartmentName: watchlist.apartmentName,
      area: watchlist.area,
    }).sort({ date: -1 });

    // 목표가보다 낮으면 알림 발송
    if (watchlist.thresholdPrice &&
        recentTrade.price <= watchlist.thresholdPrice) {
      await sendPushNotification(
        watchlist.user,
        `${watchlist.apartmentName} 목표가 도달!`,
        `${recentTrade.price}만원에 거래되었습니다.`
      );
    }
  }
}
```

---

## 6. 테스트 시나리오

### 6.1 관심단지 추가

1. **정상 추가**
   - 아파트 분석 결과 화면에서 관심단지 추가 버튼 클릭
   - 성공 메시지 표시
   - 관심단지 목록에 추가됨

2. **중복 추가**
   - 이미 등록된 아파트를 다시 추가 시도
   - 409 에러 및 중복 메시지 표시

3. **인증 없이 추가**
   - 로그인하지 않은 상태에서 추가 시도
   - 401 에러 및 로그인 화면으로 이동

### 6.2 관심단지 수정

1. **알림 활성화/비활성화**
   - 토글 버튼 클릭
   - 즉시 상태 변경 및 저장

2. **목표가 설정**
   - TextField에 금액 입력
   - 저장 버튼 클릭
   - 성공 메시지 표시

### 6.3 관심단지 삭제

1. **삭제 확인**
   - 삭제 버튼 클릭
   - 확인 다이얼로그 표시
   - 확인 시 삭제 실행

2. **다른 사용자 삭제 시도**
   - 다른 사용자의 관심단지 ID로 삭제 시도
   - 403 에러 반환

---

## 7. 구현 체크리스트

### 백엔드
- [x] Watchlist 모델 정의
- [x] 관심단지 목록 API
- [x] 관심단지 추가 API
- [x] 관심단지 수정 API
- [x] 관심단지 삭제 API
- [x] 중복 체크 로직
- [x] 권한 검증 (본인 관심단지만 수정/삭제)
- [x] 어드민 전체 조회 API
- [ ] 가격 알림 스케줄러

### 모바일 앱
- [x] WatchlistScreen
- [x] WatchlistDetailScreen (간소화 버전)
- [x] ApiService (CRUD 메서드)
- [x] 관심단지 추가 버튼 (AnalysisResultScreen)
- [x] 삭제 확인 다이얼로그

### 어드민
- [x] Watchlists 페이지
- [x] 전체 관심단지 조회 API

---

## 8. 개선 사항

### 현재 이슈
없음 - 모든 주요 기능 구현 완료

### 향후 개선
1. **가격 알림 스케줄러 구현**
   - 현재 미구현
   - 매일 1회 가격 변동 체크 및 푸시 발송

2. **관심단지 상세 화면 강화**
   - 현재는 간소화된 버전
   - 가격 추이 차트 추가
   - 최근 거래 내역 표시

3. **필터링 및 정렬**
   - 지역별 필터링
   - 알림 활성화 필터링
   - 최근 추가순/이름순 정렬

4. **관심단지 공유**
   - 관심단지를 다른 사용자와 공유
   - 공유 링크 생성

5. **가격 변동 히스토리**
   - 관심단지의 가격 변동 이력 저장
   - 차트로 시각화
