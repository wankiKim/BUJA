import cron from 'node-cron';
import logger from '../utils/logger.js';
import { getApartmentTrades } from './molitAPI.js';
import Trade from '../models/Trade.js';
import AnalysisCache from '../models/AnalysisCache.js';
import ExternalDataCache from '../models/ExternalDataCache.js';
import AppConfig from '../models/AppConfig.js';
import User from '../models/User.js';
import Payment from '../models/Payment.js';
import { collectHistoricalBatch, refreshRecentData, getCollectionStatus } from './tradeCollector.js';

/**
 * 크론잡 관리 클래스
 */
class CronJobManager {
  constructor() {
    this.jobs = [];
  }

  /**
   * 모든 크론잡 시작
   */
  start() {
    logger.info('[크론잡] 시작');

    // 1. 인기 지역 거래 데이터 업데이트 (매일 새벽 2시)
    const updateTradesJob = cron.schedule('0 2 * * *', async () => {
      await this.updatePopularRegionTrades();
    }, {
      scheduled: true,
      timezone: 'Asia/Seoul',
    });

    // 2. 오래된 캐시 통계 로깅 (매일 오전 9시)
    const cacheStatsJob = cron.schedule('0 9 * * *', async () => {
      await this.logCacheStatistics();
    }, {
      scheduled: true,
      timezone: 'Asia/Seoul',
    });

    // 3. 데이터베이스 헬스 체크 (매 시간)
    const healthCheckJob = cron.schedule('0 * * * *', async () => {
      await this.performHealthCheck();
    }, {
      scheduled: true,
      timezone: 'Asia/Seoul',
    });

    // 4. 전국 실거래 데이터 수집 (매 시간 30분)
    //    과거 데이터가 남아있으면 3개월씩 과거로, 완료되면 최신 리프레시
    const tradeCollectionJob = cron.schedule('30 * * * *', async () => {
      await this.collectNationwideTrades();
    }, {
      scheduled: true,
      timezone: 'Asia/Seoul',
    });

    // 5. 만료된 구독 처리 (매일 새벽 1시)
    const expireSubscriptionsJob = cron.schedule('0 1 * * *', async () => {
      await this.expireSubscriptions();
    }, {
      scheduled: true,
      timezone: 'Asia/Seoul',
    });

    this.jobs.push(updateTradesJob, cacheStatsJob, healthCheckJob, tradeCollectionJob, expireSubscriptionsJob);

    logger.info(`[크론잡] ${this.jobs.length}개 작업 스케줄링 완료`);
  }

  /**
   * 모든 크론잡 중지
   */
  stop() {
    this.jobs.forEach(job => job.stop());
    logger.info('[크론잡] 모든 작업 중지');
  }

  /**
   * 인기 지역의 거래 데이터 업데이트
   */
  async updatePopularRegionTrades() {
    logger.info('[크론잡] 인기 지역 거래 데이터 업데이트 시작');

    // 인기 지역 목록 (DB에서 가져오거나 기본값 사용)
    const defaultRegions = ['서울 강남', '서울 서초', '서울 송파', '수원 영통', '성남 분당'];
    const popularRegions = AppConfig.get('popularRegions', defaultRegions);

    let totalUpdated = 0;

    for (const region of popularRegions) {
      try {
        logger.info(`[크론잡] ${region} 데이터 수집 중...`);

        // 최근 3개월 데이터 수집
        const trades = await getApartmentTrades(region, null, 3);

        if (!trades.error && Array.isArray(trades) && trades.length > 0) {
          // DB에 저장 (bulk upsert)
          const bulkOps = trades.map(trade => ({
            updateOne: {
              filter: {
                apartmentName: trade.name,
                dong: trade.dong,
                dealDate: new Date(trade.date),
                area: trade.area,
                floor: trade.floor,
                price: trade.price,
              },
              update: {
                $set: {
                  apartmentName: trade.name,
                  region: region.split(' ')[0],
                  dong: trade.dong,
                  jibun: trade.jibun || '',
                  lawdCd: region,
                  dealDate: new Date(trade.date),
                  area: trade.area,
                  floor: trade.floor,
                  price: trade.price,
                  buildYear: trade.build_year || 0,
                },
              },
              upsert: true,
            },
          }));

          const result = await Trade.bulkWrite(bulkOps, { ordered: false });
          const updated = (result.upsertedCount || 0) + (result.modifiedCount || 0);
          totalUpdated += updated;

          logger.info(`[크론잡] ${region}: ${trades.length}건 수집, ${updated}건 업데이트`);
        }

        // Rate limit 방지를 위한 딜레이
        await new Promise(resolve => setTimeout(resolve, 2000));

      } catch (error) {
        logger.error(`[크론잡] ${region} 업데이트 오류:`, error);
      }
    }

    logger.info(`[크론잡] 인기 지역 거래 데이터 업데이트 완료: 총 ${totalUpdated}건 업데이트`);
  }

  /**
   * 캐시 통계 로깅
   */
  async logCacheStatistics() {
    logger.info('[크론잡] 캐시 통계 수집 시작');

    try {
      // 분석 캐시 통계
      const analysisCount = await AnalysisCache.countDocuments();
      const topAnalyses = await AnalysisCache.find()
        .sort({ hitCount: -1 })
        .limit(5)
        .select('query hitCount lastAccessedAt')
        .lean();

      logger.info(`[캐시 통계] 분석 캐시: ${analysisCount}건`);
      logger.info('[캐시 통계] 인기 검색어:');
      topAnalyses.forEach((cache, idx) => {
        logger.info(`  ${idx + 1}. "${cache.query}" - ${cache.hitCount}회 조회`);
      });

      // 외부 데이터 캐시 통계
      const externalCount = await ExternalDataCache.countDocuments();
      const externalByType = await ExternalDataCache.aggregate([
        {
          $group: {
            _id: '$dataType',
            count: { $sum: 1 },
          },
        },
      ]);

      logger.info(`[캐시 통계] 외부 데이터 캐시: ${externalCount}건`);
      externalByType.forEach(type => {
        logger.info(`  - ${type._id}: ${type.count}건`);
      });

      // 거래 데이터 통계
      const tradeCount = await Trade.countDocuments();
      const recentTradeCount = await Trade.countDocuments({
        dealDate: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      });

      logger.info(`[데이터 통계] 총 거래 데이터: ${tradeCount}건`);
      logger.info(`[데이터 통계] 최근 30일 거래: ${recentTradeCount}건`);

    } catch (error) {
      logger.error('[크론잡] 캐시 통계 수집 오류:', error);
    }

    logger.info('[크론잡] 캐시 통계 수집 완료');
  }

  /**
   * 전국 실거래 데이터 수집 (매시간)
   * 과거 수집이 남아있으면 3개월씩 과거로, 완료되면 최신 리프레시
   */
  async collectNationwideTrades() {
    const status = getCollectionStatus();

    if (status.isCompleted) {
      // 과거 수집 완료 → 최신 데이터 리프레시
      logger.info(`[크론잡] 과거 수집 완료 상태 → 최신 데이터 리프레시 (${status.monthsCollected}개월분 보유)`);
      const result = await refreshRecentData();
      if (result) {
        logger.info(`[크론잡] 리프레시: ${result.collected}건 수집, ${result.saved}건 신규`);
      }
    } else {
      // 과거 데이터 수집 계속
      logger.info(`[크론잡] 과거 데이터 수집 시작 (현재 offset: ${status.currentOffset}/${status.maxOffset})`);
      const result = await collectHistoricalBatch();
      if (result && result.status === 'ok') {
        logger.info(`[크론잡] 수집 완료: ${result.collected}건, 다음 offset: ${result.offset}`);
      }
    }
  }

  /**
   * 데이터베이스 헬스 체크
   */
  async performHealthCheck() {
    try {
      // 간단한 쿼리로 DB 연결 확인
      await Trade.findOne().limit(1).lean();
      await AnalysisCache.findOne().limit(1).lean();
      await ExternalDataCache.findOne().limit(1).lean();

      logger.info('[헬스체크] DB 연결 정상');
    } catch (error) {
      logger.error('[헬스체크] DB 연결 오류:', error);
    }
  }

  /**
   * 만료된 구독 처리 (매일 새벽 1시)
   */
  async expireSubscriptions() {
    logger.info('[크론잡] 만료 구독 처리 시작');

    try {
      const now = new Date();

      // 만료된 구독 사용자 조회
      const expiredUsers = await User.find({
        'membership.tier': { $in: ['gold', 'vip'] },
        'membership.expiresAt': { $lt: now },
      });

      if (expiredUsers.length === 0) {
        logger.info('[크론잡] 만료된 구독 없음');
        return;
      }

      for (const user of expiredUsers) {
        // User membership을 free로 리셋
        user.membership.tier = 'free';
        user.membership.autoRenew = false;
        await user.save();

        // Payment 상태를 expired로 업데이트
        await Payment.updateMany(
          {
            userId: user._id,
            status: 'active',
            expiresAt: { $lt: now },
          },
          { $set: { status: 'expired' } },
        );

        logger.info(`[구독 만료] ${user.email}: ${user.membership.tier} → free`);
      }

      logger.info(`[크론잡] ${expiredUsers.length}명 구독 만료 처리 완료`);
    } catch (error) {
      logger.error('[크론잡] 구독 만료 처리 오류:', error);
    }
  }
}

// 싱글톤 인스턴스
const cronJobManager = new CronJobManager();

export default cronJobManager;
