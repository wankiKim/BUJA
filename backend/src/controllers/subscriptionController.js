import mongoose from 'mongoose';
import crypto from 'crypto';
import User from '../models/User.js';
import Payment from '../models/Payment.js';
import DailyUsage from '../models/DailyUsage.js';
import { verifyAppleReceipt } from '../services/appleVerify.js';
import { verifyGoogleReceipt } from '../services/googleVerify.js';
import { TIER_LIMITS, getEffectiveTier, getTodayString } from '../middleware/quota.js';
import logger from '../utils/logger.js';

// 상품 ID → tier 매핑
const PRODUCT_TIER_MAP = {
  buja_gold_monthly: { tier: 'gold', amount: 3000 },
  buja_vip_monthly: { tier: 'vip', amount: 10000 },
};

/**
 * 인앱 결제 영수증 검증
 * POST /api/subscription/verify
 */
export const verifySubscription = async (req, res) => {
  try {
    const { platform, receiptData, productId } = req.body;

    if (!platform || !receiptData || !productId) {
      return res.status(400).json({
        success: false,
        message: 'platform, receiptData, productId를 모두 입력해주세요.',
      });
    }

    if (!['apple', 'google'].includes(platform)) {
      return res.status(400).json({
        success: false,
        message: '유효하지 않은 플랫폼입니다. (apple 또는 google)',
      });
    }

    const productInfo = PRODUCT_TIER_MAP[productId];
    if (!productInfo) {
      return res.status(400).json({
        success: false,
        message: '유효하지 않은 상품 ID입니다.',
      });
    }

    // 플랫폼별 영수증 검증
    let verification;
    if (platform === 'apple') {
      verification = await verifyAppleReceipt(receiptData, productId);
    } else {
      verification = await verifyGoogleReceipt(receiptData, productId);
    }

    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        message: verification.message || '영수증 검증에 실패했습니다.',
      });
    }

    // 중복 트랜잭션 체크
    const existingPayment = await Payment.findOne({
      transactionId: verification.transactionId,
    });
    if (existingPayment) {
      return res.status(409).json({
        success: false,
        message: '이미 처리된 결제입니다.',
      });
    }

    // Payment + User 동시 업데이트 (트랜잭션)
    const expiresAt = verification.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Payment.create([{
          userId: req.user._id,
          platform,
          productId,
          transactionId: verification.transactionId,
          originalTransactionId: verification.originalTransactionId,
          tier: productInfo.tier,
          amount: productInfo.amount,
          status: 'active',
          receiptData,
          verifiedAt: new Date(),
          expiresAt,
        }], { session });

        await User.findByIdAndUpdate(req.user._id, {
          'membership.tier': productInfo.tier,
          'membership.expiresAt': expiresAt,
          'membership.subscribedAt': new Date(),
          'membership.autoRenew': true,
          'membership.platform': platform,
          'membership.originalTransactionId': verification.originalTransactionId,
        }, { session });
      });
    } finally {
      await session.endSession();
    }

    const tierName = productInfo.tier === 'gold' ? '골드' : 'VIP';
    logger.info(`[구독] ${req.user.email} → ${tierName} 업그레이드 (${platform})`);

    res.json({
      success: true,
      data: {
        tier: productInfo.tier,
        expiresAt,
        message: `${tierName} 회원으로 업그레이드되었습니다.`,
      },
    });
  } catch (error) {
    logger.error('Verify subscription error:', error);
    res.status(500).json({
      success: false,
      message: '구독 처리 중 오류가 발생했습니다.',
    });
  }
};

/**
 * 구독 상태 조회
 * GET /api/subscription/status
 */
export const getSubscriptionStatus = async (req, res) => {
  try {
    const user = req.user;
    const tier = getEffectiveTier(user);
    const limit = user.role === 'superadmin' || user.role === 'admin'
      ? -1 // 무제한
      : TIER_LIMITS[tier];

    const today = getTodayString();
    const usage = await DailyUsage.findOne({ userId: user._id, date: today });
    const usedToday = usage ? usage.searchCount : 0;

    res.json({
      success: true,
      data: {
        tier,
        role: user.role,
        expiresAt: user.membership?.expiresAt || null,
        autoRenew: user.membership?.autoRenew || false,
        platform: user.membership?.platform || null,
        dailyLimit: limit,
        usedToday,
        remainingToday: limit === -1 ? -1 : Math.max(0, limit - usedToday),
      },
    });
  } catch (error) {
    logger.error('Get subscription status error:', error);
    res.status(500).json({
      success: false,
      message: '구독 상태 조회 실패',
    });
  }
};

/**
 * 구독 복원 (앱 재설치 시)
 * POST /api/subscription/restore
 */
export const restoreSubscription = async (req, res) => {
  try {
    const { platform, receiptData } = req.body;

    if (!platform || !receiptData) {
      return res.status(400).json({
        success: false,
        message: 'platform, receiptData를 입력해주세요.',
      });
    }

    // 영수증 검증
    let verification;
    if (platform === 'apple') {
      verification = await verifyAppleReceipt(receiptData);
    } else {
      verification = await verifyGoogleReceipt(receiptData);
    }

    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        message: '유효하지 않은 영수증입니다.',
      });
    }

    // originalTransactionId로 기존 결제 기록 찾기
    const existingPayment = await Payment.findOne({
      originalTransactionId: verification.originalTransactionId,
      status: 'active',
    }).sort({ createdAt: -1 });

    if (!existingPayment) {
      return res.status(404).json({
        success: false,
        message: '복원할 구독을 찾을 수 없습니다.',
      });
    }

    // 만료 안 됐으면 User membership 복원
    const expiresAt = verification.expiresAt || existingPayment.expiresAt;

    if (new Date(expiresAt) > new Date()) {
      await User.findByIdAndUpdate(req.user._id, {
        'membership.tier': existingPayment.tier,
        'membership.expiresAt': expiresAt,
        'membership.subscribedAt': existingPayment.createdAt,
        'membership.autoRenew': true,
        'membership.platform': platform,
        'membership.originalTransactionId': verification.originalTransactionId,
      });

      // 결제 기록의 userId 업데이트 (기기 변경 대비)
      existingPayment.userId = req.user._id;
      await existingPayment.save();

      const tierName = existingPayment.tier === 'gold' ? '골드' : 'VIP';
      logger.info(`[구독 복원] ${req.user.email} → ${tierName}`);

      return res.json({
        success: true,
        data: {
          tier: existingPayment.tier,
          expiresAt,
          message: `${tierName} 회원이 복원되었습니다.`,
        },
      });
    }

    res.json({
      success: true,
      data: {
        tier: 'free',
        message: '구독이 만료되었습니다. 재구독해주세요.',
      },
    });
  } catch (error) {
    logger.error('Restore subscription error:', error);
    res.status(500).json({
      success: false,
      message: '구독 복원 중 오류가 발생했습니다.',
    });
  }
};

/**
 * Apple Server-to-Server 알림 웹훅
 * POST /api/subscription/webhook/apple
 */
export const appleWebhook = async (req, res) => {
  try {
    const { notification_type, unified_receipt } = req.body;
    logger.info(`[Apple Webhook] type=${notification_type}`);

    if (!unified_receipt?.latest_receipt_info?.length) {
      return res.status(200).json({ success: true });
    }

    const latestReceipt = unified_receipt.latest_receipt_info[0];
    const originalTransactionId = latestReceipt.original_transaction_id;

    const payment = await Payment.findOne({ originalTransactionId }).sort({ createdAt: -1 });
    if (!payment) {
      logger.warn(`[Apple Webhook] Payment not found: ${originalTransactionId}`);
      return res.status(200).json({ success: true });
    }

    switch (notification_type) {
      case 'DID_RENEW':
      case 'INTERACTIVE_RENEWAL': {
        const newExpiresAt = new Date(parseInt(latestReceipt.expires_date_ms));
        payment.expiresAt = newExpiresAt;
        payment.status = 'active';
        await payment.save();

        await User.findByIdAndUpdate(payment.userId, {
          'membership.tier': payment.tier,
          'membership.expiresAt': newExpiresAt,
          'membership.autoRenew': true,
        });

        logger.info(`[Apple Webhook] Renewed: ${originalTransactionId} → ${newExpiresAt}`);
        break;
      }
      case 'DID_FAIL_TO_RENEW':
      case 'CANCEL': {
        payment.status = 'cancelled';
        payment.autoRenew = false;
        await payment.save();

        await User.findByIdAndUpdate(payment.userId, {
          'membership.autoRenew': false,
        });

        logger.info(`[Apple Webhook] Cancelled: ${originalTransactionId}`);
        break;
      }
      case 'REFUND': {
        payment.status = 'refunded';
        await payment.save();

        await User.findByIdAndUpdate(payment.userId, {
          'membership.tier': 'free',
          'membership.expiresAt': null,
          'membership.autoRenew': false,
        });

        logger.info(`[Apple Webhook] Refunded: ${originalTransactionId}`);
        break;
      }
      default:
        logger.info(`[Apple Webhook] Unhandled type: ${notification_type}`);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Apple webhook error:', error);
    res.status(200).json({ success: true }); // Apple expects 200
  }
};

/**
 * Google Play RTDN (Real-Time Developer Notifications) 웹훅
 * POST /api/subscription/webhook/google
 */
export const googleWebhook = async (req, res) => {
  try {
    const { message } = req.body;
    if (!message?.data) {
      return res.status(200).json({ success: true });
    }

    const decoded = JSON.parse(Buffer.from(message.data, 'base64').toString());
    const { subscriptionNotification } = decoded;

    if (!subscriptionNotification) {
      return res.status(200).json({ success: true });
    }

    const { notificationType, purchaseToken } = subscriptionNotification;
    logger.info(`[Google Webhook] type=${notificationType}`);

    const payment = await Payment.findOne({
      transactionId: purchaseToken,
    }).sort({ createdAt: -1 });

    if (!payment) {
      logger.warn(`[Google Webhook] Payment not found for token`);
      return res.status(200).json({ success: true });
    }

    // Google notification types:
    // 1=RECOVERED, 2=RENEWED, 3=CANCELED, 4=PURCHASED,
    // 5=ON_HOLD, 6=IN_GRACE_PERIOD, 7=RESTARTED,
    // 12=REVOKED, 13=EXPIRED
    switch (notificationType) {
      case 1: // RECOVERED
      case 2: // RENEWED
      case 7: { // RESTARTED
        const newExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        payment.expiresAt = newExpiresAt;
        payment.status = 'active';
        await payment.save();

        await User.findByIdAndUpdate(payment.userId, {
          'membership.tier': payment.tier,
          'membership.expiresAt': newExpiresAt,
          'membership.autoRenew': true,
        });

        logger.info(`[Google Webhook] Renewed: ${payment._id}`);
        break;
      }
      case 3: // CANCELED
      case 13: { // EXPIRED
        payment.status = notificationType === 3 ? 'cancelled' : 'expired';
        await payment.save();

        await User.findByIdAndUpdate(payment.userId, {
          'membership.autoRenew': false,
        });

        logger.info(`[Google Webhook] Cancelled/Expired: ${payment._id}`);
        break;
      }
      case 12: { // REVOKED
        payment.status = 'refunded';
        await payment.save();

        await User.findByIdAndUpdate(payment.userId, {
          'membership.tier': 'free',
          'membership.expiresAt': null,
          'membership.autoRenew': false,
        });

        logger.info(`[Google Webhook] Revoked: ${payment._id}`);
        break;
      }
      default:
        logger.info(`[Google Webhook] Unhandled type: ${notificationType}`);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Google webhook error:', error);
    res.status(200).json({ success: true }); // Google expects 200
  }
};
