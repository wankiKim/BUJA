import express from 'express';
import {
  getPopularSearches,
  getRecentSearches,
  clearRecentSearches,
} from '../controllers/searchController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// 인기검색어 (인증 불필요 - 공개 API)
router.get('/popular', getPopularSearches);

// 내 최근 검색 (인증 필요)
router.get('/recent', protect, getRecentSearches);

// 내 검색 기록 삭제 (인증 필요)
router.delete('/recent', protect, clearRecentSearches);

export default router;
