import express from 'express';
import rateLimit from 'express-rate-limit';
import { register, login, refresh, logout, getMe, updateProfile, changePassword, requestPasswordReset, resetPassword, updatePushToken } from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { validate, registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, updateProfileSchema } from '../middleware/validation.js';

const router = express.Router();

// 로그인/비밀번호 관련 Rate Limiting (브루트포스 방지)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15분
  max: 10, // 최대 10회
  message: { success: false, message: '로그인 시도가 너무 많습니다. 15분 후 다시 시도해주세요.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// 회원가입
router.post('/register', authLimiter, validate(registerSchema), register);

// 로그인
router.post('/login', authLimiter, validate(loginSchema), login);

// 토큰 갱신
router.post('/refresh', refresh);

// 로그아웃 (인증 필요)
router.post('/logout', protect, logout);

// 내 정보 조회 (인증 필요)
router.get('/me', protect, getMe);

// 프로필 수정 (인증 필요)
router.put('/me', protect, validate(updateProfileSchema), updateProfile);

// 비밀번호 변경 (인증 필요)
router.put('/me/password', protect, changePassword);

// 비밀번호 재설정 요청 (인증 불필요)
router.post('/forgot-password', validate(forgotPasswordSchema), requestPasswordReset);

// 비밀번호 재설정 (인증 불필요)
router.post('/reset-password', validate(resetPasswordSchema), resetPassword);

// FCM 푸시 토큰 업데이트 (인증 필요)
router.put('/push-token', protect, updatePushToken);

export default router;
