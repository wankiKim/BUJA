import SearchLog from '../models/SearchLog.js';
import logger from '../utils/logger.js';

/**
 * 인기검색어 조회 (TOP N)
 * GET /api/search/popular?limit=10&days=7
 */
export const getPopularSearches = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const days = Math.min(parseInt(req.query.days) || 7, 30);

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const popular = await SearchLog.aggregate([
      { $match: { createdAt: { $gte: since }, hasResult: true } },
      {
        $group: {
          _id: '$query',
          count: { $sum: 1 },
          lastSearchedAt: { $max: '$createdAt' },
          apartmentName: { $first: '$apartmentName' },
          region: { $first: '$region' },
        },
      },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);

    const result = popular.map((item, index) => ({
      rank: index + 1,
      query: item._id,
      count: item.count,
      apartmentName: item.apartmentName || null,
      region: item.region || null,
      lastSearchedAt: item.lastSearchedAt,
    }));

    res.json({
      success: true,
      data: result,
      period: `최근 ${days}일`,
    });
  } catch (error) {
    logger.error('Get popular searches error:', error);
    res.status(500).json({
      success: false,
      message: '인기검색어 조회 실패',
    });
  }
};

/**
 * 내 최근 검색 기록
 * GET /api/search/recent?limit=20
 */
export const getRecentSearches = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);

    // 중복 제거하여 최근 검색어만 반환
    const recent = await SearchLog.aggregate([
      { $match: { userId: req.user._id } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$query',
          lastSearchedAt: { $first: '$createdAt' },
          apartmentName: { $first: '$apartmentName' },
          region: { $first: '$region' },
          resultCount: { $first: '$resultCount' },
        },
      },
      { $sort: { lastSearchedAt: -1 } },
      { $limit: limit },
    ]);

    const result = recent.map(item => ({
      query: item._id,
      apartmentName: item.apartmentName || null,
      region: item.region || null,
      resultCount: item.resultCount,
      lastSearchedAt: item.lastSearchedAt,
    }));

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error('Get recent searches error:', error);
    res.status(500).json({
      success: false,
      message: '최근 검색 조회 실패',
    });
  }
};

/**
 * 내 검색 기록 삭제
 * DELETE /api/search/recent
 */
export const clearRecentSearches = async (req, res) => {
  try {
    const result = await SearchLog.deleteMany({ userId: req.user._id });

    res.json({
      success: true,
      message: `검색 기록 ${result.deletedCount}건이 삭제되었습니다.`,
    });
  } catch (error) {
    logger.error('Clear recent searches error:', error);
    res.status(500).json({
      success: false,
      message: '검색 기록 삭제 실패',
    });
  }
};

/**
 * 검색 기록 저장 (내부 호출용 - analyzeController에서 사용)
 */
export async function logSearch({ userId, query, apartmentName, region, dong, resultCount, hasResult }) {
  try {
    await SearchLog.create({
      userId,
      query,
      apartmentName,
      region,
      dong,
      resultCount: resultCount || 0,
      hasResult: hasResult !== false,
    });
  } catch (error) {
    // 검색 로그 실패는 서비스에 영향주지 않음
    logger.warn(`[검색 로그] 저장 실패: ${error.message}`, { stack: error.stack });
  }
}
