import express from 'express';
import { analyzeApartment, getRegions } from '../controllers/analyzeController.js';
import { protect } from '../middleware/auth.js';
import { checkQuota } from '../middleware/quota.js';
import { validate, analyzeSchema } from '../middleware/validation.js';

const router = express.Router();

// 아파트 분석 (인증 + 입력검증 + 쿼터 체크)
router.post('/', protect, validate(analyzeSchema), checkQuota, analyzeApartment);

// 지역 목록 조회
router.get('/regions', getRegions);

export default router;
