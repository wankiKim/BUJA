#!/usr/bin/env node

/**
 * 초기 데이터 수집 스크립트
 * 전국 주요 지역의 최근 18개월 실거래가 데이터를 수집하여 DB에 저장
 */

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { collectAllRegions } from '../src/services/tradeCollector.js';
import logger from '../src/utils/logger.js';

async function main() {
  try {
    logger.info('=== 초기 데이터 수집 시작 ===');

    // MongoDB 연결
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/buja';
    await mongoose.connect(mongoUri);
    logger.info(`MongoDB 연결 성공: ${mongoUri}`);

    // 데이터 수집 실행
    const result = await collectAllRegions(18);

    logger.info('=== 초기 데이터 수집 완료 ===');
    logger.info(`소요 시간: ${result.elapsed}초`);
    logger.info(`총 저장: ${result.totalSaved}건`);
    logger.info(`건너뛰기: ${result.totalSkipped}건`);

    // MongoDB 연결 종료
    await mongoose.disconnect();
    logger.info('MongoDB 연결 종료');

    process.exit(0);
  } catch (error) {
    logger.error('데이터 수집 중 오류:', error);
    process.exit(1);
  }
}

main();
