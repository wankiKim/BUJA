import User from '../models/User.js';
import Consent from '../models/Consent.js';
import Watchlist from '../models/Watchlist.js';
import PushNotification from '../models/PushNotification.js';
import Payment from '../models/Payment.js';
import { sendToAllUsers, sendToSpecificUsers } from '../services/pushService.js';
import logger from '../utils/logger.js';

// Regex 특수문자 이스케이프 (NoSQL 인젝션 방지)
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 회원 목록 조회 (어드민)
 */
export const getUsers = async (req, res) => {
  try {
    const { page = 1, limit: rawLimit = 50, search } = req.query;
    const limit = Math.min(parseInt(rawLimit) || 50, 100); // 최대 100개 제한

    const query = {};
    if (search) {
      const safeSearch = escapeRegex(search);
      query.$or = [
        { email: { $regex: safeSearch, $options: 'i' } },
        { name: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const users = await User.find(query)
      .select('-password -refreshToken')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await User.countDocuments(query);

    res.json({
      success: true,
      data: users,
      pagination: {
        total: count,
        page: parseInt(page),
        pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: '회원 목록 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 회원 상세 조회 (어드민)
 */
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id)
      .select('-password -refreshToken')
      .populate('consents.consentId');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '회원을 찾을 수 없습니다.',
      });
    }

    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    logger.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: '회원 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 회원 정보 수정 (어드민)
 */
export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, phone, role, isActive } = req.body;

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '회원을 찾을 수 없습니다.',
      });
    }

    if (name) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (role) user.role = role;
    if (isActive !== undefined) user.isActive = isActive;

    await user.save();

    logger.info(`[회원 수정] ${req.user.email}: ${user.email}`);

    res.json({
      success: true,
      message: '회원 정보가 수정되었습니다.',
      data: user,
    });
  } catch (error) {
    logger.error('Update user error:', error);
    res.status(500).json({
      success: false,
      message: '회원 수정 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 회원 삭제 (어드민)
 */
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findByIdAndDelete(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '회원을 찾을 수 없습니다.',
      });
    }

    // 관련 데이터도 삭제
    await Watchlist.deleteMany({ userId: id });

    logger.info(`[회원 삭제] ${req.user.email}: ${user.email}`);

    res.json({
      success: true,
      message: '회원이 삭제되었습니다.',
    });
  } catch (error) {
    logger.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: '회원 삭제 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 전체 사용자에게 푸시 발송 (어드민)
 */
export const sendPushToAll = async (req, res) => {
  try {
    const { title, body, data } = req.body;

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        message: '제목과 내용을 입력해주세요.',
      });
    }

    const result = await sendToAllUsers({
      title,
      body,
      data,
      sentBy: req.user._id,
    });

    logger.info(`[푸시 발송] ${req.user.email}: 전체 사용자 (${result.sentCount}명)`);

    res.json({
      success: true,
      message: `푸시 알림이 ${result.sentCount}명에게 발송되었습니다.`,
      data: result,
    });
  } catch (error) {
    logger.error('Send push to all error:', error);
    res.status(500).json({
      success: false,
      message: '푸시 발송 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 특정 사용자에게 푸시 발송 (어드민)
 */
export const sendPushToUsers = async (req, res) => {
  try {
    const { title, body, userIds, data } = req.body;

    if (!title || !body || !userIds || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: '제목, 내용, 대상 사용자를 입력해주세요.',
      });
    }

    const result = await sendToSpecificUsers({
      title,
      body,
      userIds,
      data,
      sentBy: req.user._id,
    });

    logger.info(`[푸시 발송] ${req.user.email}: ${userIds.length}명 지정`);

    res.json({
      success: true,
      message: `푸시 알림이 ${result.sentCount}명에게 발송되었습니다.`,
      data: result,
    });
  } catch (error) {
    logger.error('Send push to users error:', error);
    res.status(500).json({
      success: false,
      message: '푸시 발송 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 푸시 발송 내역 조회 (어드민)
 */
export const getPushHistory = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const notifications = await PushNotification.find()
      .sort({ sentAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('sentBy', 'name email');

    const count = await PushNotification.countDocuments();

    res.json({
      success: true,
      data: notifications,
      pagination: {
        total: count,
        page: parseInt(page),
        pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Get push history error:', error);
    res.status(500).json({
      success: false,
      message: '푸시 내역 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 관심단지 전체 조회 (어드민)
 */
export const getAllWatchlists = async (req, res) => {
  try {
    const { page = 1, limit = 50, search } = req.query;

    const query = {};
    if (search) {
      const safeSearch = escapeRegex(search);
      query.$or = [
        { apartmentName: { $regex: safeSearch, $options: 'i' } },
        { region: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const watchlists = await Watchlist.find(query)
      .populate('userId', 'name email phone')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Watchlist.countDocuments(query);

    res.json({
      success: true,
      data: watchlists,
      pagination: {
        total: count,
        page: parseInt(page),
        pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Get all watchlists error:', error);
    res.status(500).json({
      success: false,
      message: '관심단지 목록 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 대시보드 통계 조회 (어드민)
 */
export const getDashboardStats = async (req, res) => {
  try {
    const [
      totalUsers,
      activeUsers,
      totalConsents,
      totalWatchlists,
      totalPushSent,
      recentUsers,
      tierStats,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      Consent.countDocuments(),
      Watchlist.countDocuments(),
      PushNotification.countDocuments(),
      User.find()
        .select('name email createdAt')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      // 등급별 회원 수 (aggregation)
      User.aggregate([
        { $group: { _id: '$membership.tier', count: { $sum: 1 } } },
      ]),
    ]);

    // 등급별 통계 객체 변환
    const tiers = { free: 0, gold: 0, vip: 0 };
    tierStats.forEach(t => {
      if (t._id && tiers.hasOwnProperty(t._id)) {
        tiers[t._id] = t.count;
      } else if (!t._id) {
        tiers.free += t.count;
      }
    });

    res.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          active: activeUsers,
        },
        consents: totalConsents,
        watchlists: totalWatchlists,
        pushSent: totalPushSent,
        recentUsers,
        tiers,
      },
    });
  } catch (error) {
    logger.error('Get dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: '통계 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 실거래가 데이터 수집 (수동)
 */
export const collectTradeData = async (req, res) => {
  try {
    const { runManualCollection } = await import('../services/scheduler.js');
    
    logger.info('[관리자] 수동 데이터 수집 시작');
    
    // 비동기로 실행 (응답은 즉시 반환)
    runManualCollection(18)
      .then(result => {
        logger.info('[관리자] 수동 데이터 수집 완료:', result);
      })
      .catch(error => {
        logger.error('[관리자] 수동 데이터 수집 오류:', error);
      });
    
    res.json({
      success: true,
      message: '데이터 수집이 백그라운드에서 시작되었습니다. 완료까지 수 분이 소요될 수 있습니다.',
    });
  } catch (error) {
    logger.error('Collect trade data error:', error);
    res.status(500).json({
      success: false,
      message: '데이터 수집 시작 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 회원 등급 변경 (어드민)
 * PUT /api/admin/users/:id/tier
 */
export const updateUserTier = async (req, res) => {
  try {
    const { id } = req.params;
    const { tier, expiresAt } = req.body;

    if (!tier || !['free', 'gold', 'vip'].includes(tier)) {
      return res.status(400).json({
        success: false,
        message: '유효하지 않은 등급입니다. (free, gold, vip)',
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '회원을 찾을 수 없습니다.',
      });
    }

    if (tier === 'free') {
      user.membership = {
        tier: 'free',
        expiresAt: null,
        subscribedAt: null,
        autoRenew: false,
        platform: null,
        originalTransactionId: null,
      };
    } else {
      user.membership = {
        tier,
        expiresAt: expiresAt ? new Date(expiresAt) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        subscribedAt: new Date(),
        autoRenew: false,
        platform: 'admin',
        originalTransactionId: null,
      };

      // Payment 기록 생성
      await Payment.create({
        userId: user._id,
        platform: 'admin',
        productId: tier === 'gold' ? 'buja_gold_monthly' : 'buja_vip_monthly',
        tier,
        amount: 0,
        status: 'active',
        verifiedAt: new Date(),
        expiresAt: user.membership.expiresAt,
      });
    }

    await user.save();

    const tierName = { free: '무료', gold: '골드', vip: 'VIP' }[tier];
    logger.info(`[관리자 등급변경] ${req.user.email} → ${user.email}: ${tierName}`);

    res.json({
      success: true,
      message: `${user.name}님의 등급이 ${tierName}(으)로 변경되었습니다.`,
      data: user,
    });
  } catch (error) {
    logger.error('Update user tier error:', error);
    res.status(500).json({
      success: false,
      message: '등급 변경 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 구독 통계 조회 (어드민)
 * GET /api/admin/stats/subscriptions
 */
export const getSubscriptionStats = async (req, res) => {
  try {
    const [tierStats, revenueStats, recentPayments] = await Promise.all([
      // 등급별 회원 수
      User.aggregate([
        { $group: { _id: '$membership.tier', count: { $sum: 1 } } },
      ]),
      // 월별 매출 (최근 6개월)
      Payment.aggregate([
        { $match: { status: 'active', amount: { $gt: 0 } } },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 6 },
      ]),
      // 최근 결제 10건
      Payment.find()
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    // 등급별 통계를 객체로 변환
    const tiers = { free: 0, gold: 0, vip: 0 };
    tierStats.forEach(t => {
      if (t._id && tiers.hasOwnProperty(t._id)) {
        tiers[t._id] = t.count;
      } else if (!t._id) {
        tiers.free += t.count; // null tier = free
      }
    });

    res.json({
      success: true,
      data: {
        tiers,
        revenue: revenueStats,
        recentPayments,
      },
    });
  } catch (error) {
    logger.error('Get subscription stats error:', error);
    res.status(500).json({
      success: false,
      message: '구독 통계 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 결제 내역 조회 (어드민)
 * GET /api/admin/payments
 */
export const getPayments = async (req, res) => {
  try {
    const { page = 1, limit: rawLimit = 20, status, platform } = req.query;
    const limit = Math.min(parseInt(rawLimit) || 20, 100);

    const query = {};
    if (status) query.status = status;
    if (platform) query.platform = platform;

    const [payments, count] = await Promise.all([
      Payment.find(query)
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip((page - 1) * limit)
        .lean(),
      Payment.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: payments,
      pagination: {
        total: count,
        page: parseInt(page),
        pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Get payments error:', error);
    res.status(500).json({
      success: false,
      message: '결제 내역 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 실거래가 데이터 통계 조회
 */
export const getTradeDataStats = async (req, res) => {
  try {
    const Trade = (await import('../models/Trade.js')).default;
    
    // 총 거래 건수
    const totalTrades = await Trade.countDocuments();
    
    // 최근 거래 날짜
    const latestTrade = await Trade.findOne().sort({ dealDate: -1 }).select('dealDate');
    
    // 가장 오래된 거래 날짜
    const oldestTrade = await Trade.findOne().sort({ dealDate: 1 }).select('dealDate');
    
    // 지역별 거래 건수
    const tradesByRegion = await Trade.aggregate([
      {
        $group: {
          _id: '$region',
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]);
    
    // 아파트별 거래 건수 (상위 10개)
    const tradesByApartment = await Trade.aggregate([
      {
        $group: {
          _id: '$apartmentName',
          count: { $sum: 1 },
          region: { $first: '$region' },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]);
    
    res.json({
      success: true,
      data: {
        totalTrades,
        latestTradeDate: latestTrade?.dealDate,
        oldestTradeDate: oldestTrade?.dealDate,
        tradesByRegion,
        tradesByApartment,
      },
    });
  } catch (error) {
    logger.error('Get trade data stats error:', error);
    res.status(500).json({
      success: false,
      message: '데이터 통계 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};
