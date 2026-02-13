import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { collectAllRegions } from '../src/services/tradeCollector.js';
import logger from '../src/utils/logger.js';

// 환경변수 로드
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/buja';

async function main() {
  try {
    // MongoDB 연결
    logger.info('MongoDB 연결 중...');
    await mongoose.connect(MONGODB_URI);
    logger.info('MongoDB 연결 완료');

    // 전국 데이터 수집
    logger.info('=== 전국 데이터 수집 시작 ===');
    logger.info('대상: 229개 시군구');
    logger.info('기간: 최근 18개월');
    logger.info('');

    const result = await collectAllRegions(18);

    logger.info('');
    logger.info('=== 수집 완료 ===');
    logger.info(`총 저장: ${result.totalSaved}건`);
    logger.info(`건너뛰기: ${result.totalSkipped}건`);
    logger.info(`소요 시간: ${result.elapsed}초`);

    process.exit(0);
  } catch (error) {
    logger.error('수집 실패:', error);
    process.exit(1);
  }
}

main();
