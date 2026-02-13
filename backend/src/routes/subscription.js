import express from 'express';
import {
  verifySubscription,
  getSubscriptionStatus,
  restoreSubscription,
  appleWebhook,
  googleWebhook,
} from '../controllers/subscriptionController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// 웹훅 (인증 불필요 - 서버간 통신)
router.post('/webhook/apple', appleWebhook);
router.post('/webhook/google', googleWebhook);

// 아래 라우트는 인증 필요
router.use(protect);

// 인앱 결제 영수증 검증
router.post('/verify', verifySubscription);

// 구독 상태 조회
router.get('/status', getSubscriptionStatus);

// 구독 복원 (앱 재설치)
router.post('/restore', restoreSubscription);

export default router;
