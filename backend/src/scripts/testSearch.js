/**
 * searchTrades 함수 통합 테스트
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import RegionCode from '../models/RegionCode.js';
import AppConfig from '../models/AppConfig.js';
import { searchTrades } from '../services/tradeSearch.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../../.env') });

await mongoose.connect(process.env.MONGODB_URI);
await RegionCode.loadCache();
await AppConfig.loadCache();

const testQueries = [
  '강남 래미안',
  '서울 잠실 엘스',
  '분당 정자동',
  '수원 영통',
  '해운대 센텀',
  '천안 불당',
  '전주 완산',
  '부천 중동',
  '화성 동탄',
  '세종',
  '대전 유성',
  '제주',
];

console.log('=== searchTrades 통합 테스트 ===\n');

for (const query of testQueries) {
  try {
    const result = await searchTrades(query, 18);

    if (result.error) {
      console.log(`"${query}" → 에러: ${result.error}`);
    } else {
      const trades = result.trades || [];
      const apts = [...new Set(trades.map(t => t.apartmentName))];
      const dongs = [...new Set(trades.map(t => t.dong))];
      const prices = trades.map(t => t.price).filter(Boolean);
      const avgPrice = prices.length > 0 ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0;

      console.log(
        `"${query}" → ${trades.length}건 | ` +
        `${apts.length}개 아파트 | ` +
        `동: ${dongs.slice(0, 3).join(', ')}${dongs.length > 3 ? '...' : ''} | ` +
        `평균가: ${avgPrice.toLocaleString()}만원 | ` +
        `파싱: ${JSON.stringify(result.parsed)}`
      );

      // 대표 아파트 3개 출력
      if (apts.length > 0) {
        console.log(`   아파트: ${apts.slice(0, 5).join(', ')}${apts.length > 5 ? ` 외 ${apts.length - 5}개` : ''}`);
      }
    }
  } catch (err) {
    console.log(`"${query}" → 예외: ${err.message}`);
  }
  console.log('');
}

await mongoose.disconnect();
