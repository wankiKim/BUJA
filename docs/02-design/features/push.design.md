# 푸시 알림 기능 설계서

## 1. 기능 개요

### 목적
어드민이 사용자들에게 푸시 알림을 발송하여 중요한 정보를 전달합니다.

### 범위
- 전체 사용자 푸시 발송 (어드민)
- 특정 사용자 푸시 발송 (어드민)
- 푸시 발송 히스토리 조회 (어드민)
- FCM 토큰 관리

---

## 2. API 설계

### 2.1 전체 사용자 푸시 발송

**Endpoint**: `POST /api/admin/push/send-all`  
**권한**: 어드민  
**Request Body**:
```json
{
  "title": "알림 제목",
  "body": "알림 내용"
}
```

### 2.2 특정 사용자 푸시 발송

**Endpoint**: `POST /api/admin/push/send`  
**권한**: 어드민  
**Request Body**:
```json
{
  "userIds": ["user_id_1", "user_id_2"],
  "title": "알림 제목",
  "body": "알림 내용"
}
```

### 2.3 푸시 히스토리 조회

**Endpoint**: `GET /api/admin/push/history`  
**권한**: 어드민

---

## 3. 구현 체크리스트

### 백엔드
- [x] 전체 사용자 푸시 발송 API
- [x] 특정 사용자 푸시 발송 API
- [x] 푸시 히스토리 조회 API
- [x] FCM 토큰 관리
- [x] Firebase Admin SDK 연동

### 모바일 앱
- [x] FCM 토큰 등록
- [x] 푸시 알림 수신 처리
- [x] PushNotificationService

### 어드민
- [x] PushNotifications 페이지
- [x] 전체 발송 폼
- [x] 개별 발송 폼
- [x] 히스토리 테이블

---

## 4. 결론

푸시 알림 기능은 어드민 전용 기능으로, 모든 핵심 기능이 구현되어 있습니다.
