import Watchlist from '../models/Watchlist.js';
import logger from '../utils/logger.js';

/**
 * 관심단지 목록 조회
 */
export const getWatchlist = async (req, res) => {
  try {
    const watchlist = await Watchlist.find({ userId: req.user._id })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: watchlist,
      count: watchlist.length,
    });
  } catch (error) {
    logger.error('Get watchlist error:', error);
    res.status(500).json({
      success: false,
      message: '관심단지 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 관심단지 추가
 */
export const addWatchlist = async (req, res) => {
  try {
    const {
      apartmentName, region, dong, area, pyeong, buildYear,
      latestPrice, latestDealDate, thresholdPrice, alertEnabled, memo,
    } = req.validatedBody;

    // 중복 체크
    const existing = await Watchlist.findOne({
      userId: req.user._id,
      apartmentName,
      region,
      area: area || null,
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: '이미 등록된 관심단지입니다.',
      });
    }

    const watchlist = await Watchlist.create({
      userId: req.user._id,
      apartmentName,
      region,
      dong,
      area,
      pyeong: pyeong || (area ? Math.round(area * 0.3025) : undefined),
      buildYear,
      latestPrice,
      latestDealDate,
      thresholdPrice: thresholdPrice || 0,
      alertEnabled: alertEnabled !== false,
      memo,
    });

    logger.info(`[관심단지 추가] ${req.user.email}: ${region} ${dong || ''} ${apartmentName}`);

    res.status(201).json({
      success: true,
      message: '관심단지에 추가되었습니다.',
      data: watchlist,
    });
  } catch (error) {
    logger.error('Add watchlist error:', error);

    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: '이미 등록된 관심단지입니다.',
      });
    }

    res.status(500).json({
      success: false,
      message: '관심단지 추가 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 관심단지 수정
 */
export const updateWatchlist = async (req, res) => {
  try {
    const { id } = req.params;
    const { thresholdPrice, alertEnabled, memo } = req.body;

    const watchlist = await Watchlist.findOne({
      _id: id,
      userId: req.user._id,
    });

    if (!watchlist) {
      return res.status(404).json({
        success: false,
        message: '관심단지를 찾을 수 없습니다.',
      });
    }

    if (thresholdPrice !== undefined) watchlist.thresholdPrice = thresholdPrice;
    if (alertEnabled !== undefined) watchlist.alertEnabled = alertEnabled;
    if (memo !== undefined) watchlist.memo = memo;

    await watchlist.save();

    res.json({
      success: true,
      message: '관심단지가 수정되었습니다.',
      data: watchlist,
    });
  } catch (error) {
    logger.error('Update watchlist error:', error);
    res.status(500).json({
      success: false,
      message: '관심단지 수정 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 관심단지 삭제
 */
export const deleteWatchlist = async (req, res) => {
  try {
    const { id } = req.params;

    const watchlist = await Watchlist.findOneAndDelete({
      _id: id,
      userId: req.user._id,
    });

    if (!watchlist) {
      return res.status(404).json({
        success: false,
        message: '관심단지를 찾을 수 없습니다.',
      });
    }

    logger.info(`[관심단지 삭제] ${req.user.email}: ${watchlist.apartmentName}`);

    res.json({
      success: true,
      message: '관심단지에서 삭제되었습니다.',
    });
  } catch (error) {
    logger.error('Delete watchlist error:', error);
    res.status(500).json({
      success: false,
      message: '관심단지 삭제 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 관심단지 등록 여부 체크
 * GET /api/watchlist/check?apartmentName=잠실엘스&region=서울
 */
export const checkWatchlist = async (req, res) => {
  try {
    const { apartmentName, region, area } = req.query;

    if (!apartmentName || !region) {
      return res.status(400).json({
        success: false,
        message: 'apartmentName, region 파라미터가 필요합니다.',
      });
    }

    const query = {
      userId: req.user._id,
      apartmentName,
      region,
    };
    if (area) query.area = Number(area);

    const existing = await Watchlist.findOne(query);

    res.json({
      success: true,
      data: {
        isWatching: !!existing,
        watchlistId: existing?._id || null,
      },
    });
  } catch (error) {
    logger.error('Check watchlist error:', error);
    res.status(500).json({
      success: false,
      message: '관심단지 확인 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};
