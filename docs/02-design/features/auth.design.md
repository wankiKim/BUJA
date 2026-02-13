# 회원 인증 기능 설계서

## 1. 기능 개요

### 목적
부동산 AI 투자분석 시스템의 회원 인증 및 권한 관리 기능을 제공합니다.

### 범위
- 회원가입 (이메일 인증)
- 로그인/로그아웃
- JWT 기반 토큰 인증
- 토큰 자동 갱신
- 사용자 정보 관리
- FCM 푸시 토큰 관리
- 역할 기반 접근 제어 (사용자/관리자)

---

## 2. API 설계

### 2.1 회원가입

#### Endpoint
```
POST /api/auth/register
```

#### Request Body
```json
{
  "email": "user@example.com",
  "password": "password123",
  "name": "홍길동",
  "phone": "010-1234-5678",
  "consents": [
    {
      "consentId": "consent_id_1",
      "agreed": true
    }
  ]
}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "회원가입이 완료되었습니다",
  "data": {
    "user": {
      "_id": "user_id",
      "email": "user@example.com",
      "name": "홍길동",
      "role": "user"
    },
    "accessToken": "jwt_access_token",
    "refreshToken": "jwt_refresh_token"
  }
}
```

#### Validation Rules
- email: 필수, 이메일 형식, 중복 불가
- password: 필수, 최소 6자
- name: 필수, 최소 2자
- phone: 선택, 전화번호 형식
- consents: 필수 동의서는 반드시 포함

---

### 2.2 로그인

#### Endpoint
```
POST /api/auth/login
```

#### Request Body
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "로그인 성공",
  "data": {
    "user": {
      "_id": "user_id",
      "email": "user@example.com",
      "name": "홍길동",
      "role": "user"
    },
    "accessToken": "jwt_access_token",
    "refreshToken": "jwt_refresh_token"
  }
}
```

#### Error Responses
- 401: 이메일 또는 비밀번호 오류
- 403: 계정 비활성화

---

### 2.3 토큰 갱신

#### Endpoint
```
POST /api/auth/refresh
```

#### Request Body
```json
{
  "refreshToken": "jwt_refresh_token"
}
```

#### Response (Success)
```json
{
  "success": true,
  "data": {
    "accessToken": "new_jwt_access_token",
    "refreshToken": "new_jwt_refresh_token"
  }
}
```

#### Error Responses
- 401: 유효하지 않은 Refresh Token
- 403: 만료된 Refresh Token

---

### 2.4 로그아웃

#### Endpoint
```
POST /api/auth/logout
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "로그아웃되었습니다"
}
```

---

### 2.5 내 정보 조회

#### Endpoint
```
GET /api/auth/me
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Response (Success)
```json
{
  "success": true,
  "data": {
    "_id": "user_id",
    "email": "user@example.com",
    "name": "홍길동",
    "phone": "010-1234-5678",
    "role": "user",
    "isActive": true,
    "createdAt": "2025-01-01T00:00:00.000Z"
  }
}
```

---

### 2.6 FCM 푸시 토큰 등록

#### Endpoint
```
PUT /api/auth/push-token
```

#### Headers
```
Authorization: Bearer {accessToken}
```

#### Request Body
```json
{
  "pushToken": "fcm_device_token"
}
```

#### Response (Success)
```json
{
  "success": true,
  "message": "푸시 토큰이 등록되었습니다"
}
```

---

## 3. 데이터 모델

### 3.1 User Model

```javascript
{
  _id: ObjectId,
  email: String (unique, required),
  password: String (hashed, required),
  name: String (required),
  phone: String (optional),
  role: String (enum: ['user', 'admin'], default: 'user'),
  isActive: Boolean (default: true),
  pushToken: String (optional),
  consents: [
    {
      consentId: ObjectId,
      agreed: Boolean,
      agreedAt: Date
    }
  ],
  createdAt: Date,
  updatedAt: Date
}
```

### 3.2 JWT Token 구조

#### Access Token
- Payload:
  ```json
  {
    "userId": "user_id",
    "email": "user@example.com",
    "role": "user"
  }
  ```
- 만료 시간: 15분
- Secret: `process.env.JWT_SECRET`

#### Refresh Token
- Payload:
  ```json
  {
    "userId": "user_id"
  }
  ```
- 만료 시간: 7일
- Secret: `process.env.JWT_REFRESH_SECRET`

---

## 4. 클라이언트 구현

### 4.1 모바일 앱 (Flutter)

#### 화면 구성
- **LoginScreen**: 로그인 화면
  - 이메일/비밀번호 입력
  - 로그인 버튼
  - 회원가입 링크

- **RegisterScreen**: 회원가입 화면
  - 이메일/비밀번호/이름/전화번호 입력
  - 동의서 목록 표시 및 동의 체크
  - 회원가입 버튼

- **ProfileScreen**: 내 정보 화면
  - 사용자 정보 표시
  - 로그아웃 버튼

#### API Service
- 파일: `mobile/lib/services/api_service.dart`
- 주요 메서드:
  - `register()`: 회원가입
  - `login()`: 로그인
  - `logout()`: 로그아웃
  - `getMe()`: 내 정보 조회
  - `updatePushToken()`: FCM 토큰 등록

#### 토큰 관리
- Interceptor를 통한 자동 토큰 추가
- 401 에러 시 자동 Refresh Token 갱신
- 갱신 실패 시 로그아웃 및 로그인 화면 이동

### 4.2 어드민 (React)

#### 페이지 구성
- **Login**: 관리자 로그인 화면

#### API Service
- 파일: `admin/src/services/api.js`
- Interceptor를 통한 자동 토큰 관리
- 401 에러 시 자동 Refresh Token 갱신

---

## 5. 보안 요구사항

### 5.1 비밀번호 보안
- bcrypt를 사용한 해싱 (salt rounds: 10)
- 최소 6자 이상

### 5.2 토큰 보안
- Access Token: 짧은 만료 시간 (15분)
- Refresh Token: 긴 만료 시간 (7일)
- HTTPS 통신 필수
- HttpOnly 쿠키 사용 권장

### 5.3 입력 검증
- 이메일 형식 검증
- SQL Injection 방지
- XSS 방지

---

## 6. 에러 처리

### 6.1 에러 코드

| 코드 | 메시지 | 설명 |
|------|--------|------|
| 400 | 잘못된 요청입니다 | 필수 필드 누락 또는 형식 오류 |
| 401 | 인증에 실패했습니다 | 로그인 정보 오류 |
| 403 | 접근 권한이 없습니다 | 계정 비활성화 또는 권한 부족 |
| 409 | 이미 존재하는 이메일입니다 | 이메일 중복 |
| 500 | 서버 오류가 발생했습니다 | 내부 서버 오류 |

### 6.2 클라이언트 에러 처리
- 네트워크 에러: 재시도 안내
- 401 에러: 자동 토큰 갱신 시도
- 기타 에러: 사용자에게 에러 메시지 표시

---

## 7. 테스트 시나리오

### 7.1 회원가입
1. 필수 필드 누락 시 400 에러 반환
2. 이메일 중복 시 409 에러 반환
3. 정상 가입 시 201 상태 코드 및 토큰 반환
4. 비밀번호는 해싱되어 저장

### 7.2 로그인
1. 잘못된 이메일 시 401 에러 반환
2. 잘못된 비밀번호 시 401 에러 반환
3. 정상 로그인 시 200 상태 코드 및 토큰 반환

### 7.3 토큰 갱신
1. 유효한 Refresh Token으로 새 Access Token 발급
2. 만료된 Refresh Token 시 401 에러 반환
3. 잘못된 Refresh Token 시 401 에러 반환

### 7.4 인증 보호
1. 토큰 없이 보호된 API 호출 시 401 에러 반환
2. 만료된 Access Token으로 호출 시 401 에러 반환
3. 관리자 전용 API를 일반 사용자가 호출 시 403 에러 반환

---

## 8. 구현 체크리스트

### 백엔드
- [x] User 모델 정의
- [x] 회원가입 API
- [x] 로그인 API
- [x] 로그아웃 API
- [x] 토큰 갱신 API
- [x] 내 정보 조회 API
- [x] FCM 토큰 등록 API
- [x] JWT 미들웨어
- [x] 권한 검증 미들웨어
- [x] 입력 검증 미들웨어

### 모바일 앱
- [x] LoginScreen
- [x] RegisterScreen
- [x] ProfileScreen
- [x] ApiService (인증 메서드)
- [x] Interceptor (자동 토큰 관리)
- [x] AuthProvider (상태 관리)

### 어드민
- [x] Login 페이지
- [x] API Service (인증 메서드)
- [x] Interceptor (자동 토큰 관리)
- [x] AuthStore (상태 관리)

---

## 9. 개선 사항

### 현재 이슈
1. **푸시 토큰 API 중복**
   - `/api/auth/push-token`
   - `/api/users/push-token`
   - 권장: `/api/auth/push-token`로 통일

### 향후 개선
1. 이메일 인증 기능 추가
2. 비밀번호 재설정 기능 추가
3. 소셜 로그인 (Google, Kakao) 추가
4. 2단계 인증 (2FA) 추가
5. 계정 비활성화/삭제 기능 추가
