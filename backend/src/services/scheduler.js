import cron from 'node-cron';
import { collectHistoricalBatch, refreshRecentData, getCollectionStatus } from './tradeCollector.js';
import logger from '../utils/logger.js';

/**
 * 데이터 수집 스케줄러 (레거시 호환)
 * 실제 스케줄링은 cronJobs.js에서 처리됨
 */
export const startScheduler = () => {
  logger.info('[스케줄러] 데이터 수집은 cronJobs.js에서 관리됩니다');
  const status = getCollectionStatus();
  logger.info(`[스케줄러] 현재 상태: offset=${status.currentOffset}, 완료=${status.isCompleted}`);
};

/**
 * 수동으로 데이터 수집 실행
 */
export const runManualCollection = async () => {
  logger.info('[수동 수집] 데이터 수집 시작');
  try {
    const status = getCollectionStatus();
    const result = status.isCompleted
      ? await refreshRecentData()
      : await collectHistoricalBatch();
    logger.info('[수동 수집] 완료:', result);
    return result;
  } catch (error) {
    logger.error('[수동 수집] 오류:', error);
    throw error;
  }
};

export default { startScheduler, runManualCollection };
