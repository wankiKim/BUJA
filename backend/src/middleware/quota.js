import DailyUsage from '../models/DailyUsage.js';
import AppConfig from '../models/AppConfig.js';
import logger from '../utils/logger.js';

// 기본값 (AppConfig 로드 실패 시 폴백)
const DEFAULT_TIER_LIMITS = { free: 10, gold: 30, vip: 100 };

// AppConfig에서 동적으로 가져오거나 기본값 사용
function getTierLimits() {
  const configLimits = AppConfig.get('tierLimits');
  return configLimits || DEFAULT_TIER_LIMITS;
}

// 호환성을 위한 TIER_LIMITS getter
const TIER_LIMITS = new Proxy(DEFAULT_TIER_LIMITS, {
  get(target, prop) {
    const limits = getTierLimits();
    return limits[prop] !== undefined ? limits[prop] : target[prop];
  },
});

/**
 * 사용자의 유효 tier 결정 (만료 확인 포함)
 */
function getEffectiveTier(user) {
  if (!user.membership || !user.membership.tier || user.membership.tier === 'free') {
    return 'free';
  }

  // 만료일 확인
  if (user.membership.expiresAt && new Date(user.membership.expiresAt) < new Date()) {
    return 'free';
  }

  return user.membership.tier;
}

/**
 * 오늘 날짜 문자열 (YYYY-MM-DD, KST 기준)
 */
function getTodayString() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().split('T')[0];
}

/**
 * 검색 쿼터 체크 미들웨어
 */
export const checkQuota = async (req, res, next) => {
  try {
    const user = req.user;

    // superadmin / admin → 무제한
    if (user.role === 'superadmin' || user.role === 'admin') {
      return next();
    }

    const tier = getEffectiveTier(user);
    const limit = TIER_LIMITS[tier];
    const today = getTodayString();

    // 원자적 업데이트로 race condition 방지
    const usage = await DailyUsage.findOneAndUpdate(
      { userId: user._id, date: today },
      { $setOnInsert: { userId: user._id, date: today, searchCount: 0, searches: [] } },
      { upsert: true, new: true }
    );

    // 한도 초과 체크
    if (usage.searchCount >= limit) {
      const upgradeTiers = [];
      if (tier === 'free') {
        upgradeTiers.push(
          { tier: 'gold', limit: TIER_LIMITS.gold, price: 3000 },
          { tier: 'vip', limit: TIER_LIMITS.vip, price: 10000 },
        );
      } else if (tier === 'gold') {
        upgradeTiers.push(
          { tier: 'vip', limit: TIER_LIMITS.vip, price: 10000 },
        );
      }

      return res.status(429).json({
        success: false,
        message: `오늘 검색 한도(${limit}회)를 초과했습니다.${
          upgradeTiers.length > 0
            ? ` ${upgradeTiers[0].tier === 'gold' ? '골드' : 'VIP'} 회원으로 업그레이드하면 ${upgradeTiers[0].limit}회까지 검색할 수 있습니다.`
            : ''
        }`,
        errorCode: 'QUOTA_EXCEEDED',
        data: {
          tier,
          dailyLimit: limit,
          usedToday: usage.searchCount,
          upgradeTiers,
        },
      });
    }

    // 원자적 카운트 증가
    const updated = await DailyUsage.findOneAndUpdate(
      { userId: user._id, date: today, searchCount: { $lt: limit } },
      {
        $inc: { searchCount: 1 },
        $push: { searches: { query: req.body.query || '', timestamp: new Date() } },
      },
      { new: true }
    );

    if (!updated) {
      // 동시 요청으로 한도 초과됨
      return res.status(429).json({
        success: false,
        message: `오늘 검색 한도(${limit}회)를 초과했습니다.`,
        errorCode: 'QUOTA_EXCEEDED',
        data: { tier, dailyLimit: limit, usedToday: limit, upgradeTiers: [] },
      });
    }

    // 응답에 쿼터 정보 추가 (컨트롤러에서 사용 가능)
    req.quotaInfo = {
      tier,
      dailyLimit: limit,
      usedToday: updated.searchCount,
      remainingToday: limit - updated.searchCount,
    };

    next();
  } catch (error) {
    logger.error('[checkQuota] 오류:', error);
    return res.status(500).json({
      success: false,
      message: '사용량 확인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    });
  }
};

export { TIER_LIMITS, getEffectiveTier, getTodayString };
