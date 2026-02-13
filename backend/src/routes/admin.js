import express from 'express';
import {
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  updateUserTier,
  sendPushToAll,
  sendPushToUsers,
  getPushHistory,
  getDashboardStats,
  getSubscriptionStats,
  getAllWatchlists,
  collectTradeData,
  getTradeDataStats,
  getPayments,
} from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// 모든 라우트는 어드민 이상 권한 필요
router.use(protect);
router.use(authorize('admin', 'superadmin'));

// 회원 관리
router.get('/users', getUsers);
router.get('/users/:id', getUserById);
router.put('/users/:id/tier', updateUserTier);  // 더 구체적인 경로 먼저
router.put('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);

// 푸시 알림
router.post('/push/send-all', sendPushToAll);
router.post('/push/send', sendPushToUsers);
router.get('/push/history', getPushHistory);

// 통계
router.get('/stats/dashboard', getDashboardStats);
router.get('/stats/subscriptions', getSubscriptionStats);

// 관심단지
router.get('/watchlists', getAllWatchlists);

// 결제 관리
router.get('/payments', getPayments);

// 데이터 수집 (실거래가)
router.post('/data/collect', collectTradeData);
router.get('/data/stats', getTradeDataStats);

export default router;
