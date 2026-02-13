import express from 'express';
import {
  getWatchlist,
  addWatchlist,
  updateWatchlist,
  deleteWatchlist,
  checkWatchlist,
} from '../controllers/watchlistController.js';
import { protect } from '../middleware/auth.js';
import { validate, watchlistSchema } from '../middleware/validation.js';

const router = express.Router();

// 모든 라우트는 인증 필요
router.use(protect);

// 관심단지 등록 여부 체크 (/:id 보다 위에!)
router.get('/check', checkWatchlist);

// 관심단지 목록 조회
router.get('/', getWatchlist);

// 관심단지 추가
router.post('/', validate(watchlistSchema), addWatchlist);

// 관심단지 수정
router.put('/:id', updateWatchlist);

// 관심단지 삭제
router.delete('/:id', deleteWatchlist);

export default router;
