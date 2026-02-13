import express from 'express';
import { updatePushToken } from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// FCM 푸시 토큰 업데이트 (인증 필요)
router.put('/push-token', protect, updatePushToken);

export default router;
