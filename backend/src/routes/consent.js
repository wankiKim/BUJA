import express from 'express';
import {
  getActiveConsents,
  getConsentById,
  getAllConsents,
  createConsent,
  updateConsent,
  deleteConsent,
} from '../controllers/consentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validate, consentSchema } from '../middleware/validation.js';

const router = express.Router();

// 공개 라우트 (회원가입용)
router.get('/active', getActiveConsents);
router.get('/:id', getConsentById);

// 어드민 전용 라우트
router.get('/', protect, authorize('admin'), getAllConsents);
router.post('/', protect, authorize('admin'), validate(consentSchema), createConsent);
router.put('/:id', protect, authorize('admin'), updateConsent);
router.delete('/:id', protect, authorize('admin'), deleteConsent);

export default router;
