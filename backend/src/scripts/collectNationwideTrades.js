/**
 * 전국 실거래 데이터 수집 스크립트
 * 모든 지역코드에 대해 국토교통부 API에서 거래 데이터를 수집하여 MongoDB에 저장
 *
 * 실행: node backend/src/scripts/collectNationwideTrades.js
 * 옵션: MONTHS=6 node backend/src/scripts/collectNationwideTrades.js  (기본: 3개월)
 */
import mongoose from 'mongoose';
import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../../.env') });

// Trade 스키마 (인라인 - models/Trade.js와 동일)
const tradeSchema = new mongoose.Schema({
  apartmentName: { type: String, required: true, index: true },
  region: { type: String, index: true },
  dong: { type: String, index: true },
  jibun: String,
  lawdCd: { type: String, index: true },
  dealDate: { type: Date, required: true, index: true },
  area: Number,
  floor: Number,
  price: { type: Number, required: true },
  buildYear: Number,
});
tradeSchema.index({ apartmentName: 1, dealDate: -1 });
tradeSchema.index({ lawdCd: 1, dealDate: -1 });

const Trade = mongoose.models.Trade || mongoose.model('Trade', tradeSchema);

// 설정
const MONTHS = parseInt(process.env.MONTHS || '3', 10);
const BATCH_SIZE = 3;        // 동시 API 호출 수
const DELAY_BETWEEN_BATCHES = 1500; // 배치 간 딜레이 (ms)
const DELAY_BETWEEN_PAGES = 300;    // 페이지 간 딜레이 (ms)
const NUM_OF_ROWS = 1000;
const MAX_PAGES = 5;
const API_URL = 'http://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';

// 상위 시 코드 (하위 구에서 이미 수집하므로 skip)
const PARENT_CODES = new Set([
  '41110', '41130', '41170', '41190', '41270', '41280', '41460', '41590',
  '43110', '44130', '52110', '47110', '48120',
]);

// 레거시 코드 (신 코드에서 이미 수집하므로 skip)
const LEGACY_CODES = new Set([
  // 강원 42→51
  '42110', '42130', '42150', '42170', '42190', '42210', '42230',
  '42720', '42730', '42750', '42760', '42770', '42780', '42790',
  '42800', '42810', '42820', '42830',
  // 전북 45→52
  '45110', '45111', '45113', '45130', '45140', '45180', '45190',
  '45210', '45710', '45720', '45730', '45740', '45750', '45770',
  '45790', '45800',
  // 군위 47720
  '47720',
]);

/**
 * 단일 지역+월 API 호출 (페이지네이션 포함)
 */
async function fetchTrades(serviceKey, lawdCd, dealYmd) {
  const allItems = [];

  for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
    try {
      const fullUrl = `${API_URL}?serviceKey=${serviceKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=${NUM_OF_ROWS}&pageNo=${pageNo}`;

      const response = await axios.get(fullUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 10000,
      });

      let result;
      const xmlData = response.data;

      if (typeof xmlData === 'object' && xmlData.response) {
        result = xmlData;
      } else if (typeof xmlData === 'string') {
        if (xmlData.includes('Request Blocked')) return allItems;
        result = await parseStringPromise(xmlData);
      } else {
        return allItems;
      }

      const totalCount = parseInt(
        result?.response?.body?.totalCount
        || result?.response?.body?.[0]?.totalCount?.[0]
        || '0', 10);

      let items = result?.response?.body?.items?.item
        || result?.response?.body?.[0]?.items?.[0]?.item
        || [];

      if (!Array.isArray(items) && items) items = [items];
      allItems.push(...items);

      if (allItems.length >= totalCount || items.length < NUM_OF_ROWS) break;

      await new Promise(r => setTimeout(r, DELAY_BETWEEN_PAGES));
    } catch (err) {
      // timeout 또는 네트워크 에러는 조용히 넘김
      break;
    }
  }

  return allItems;
}

/**
 * API 아이템을 Trade 문서로 변환
 */
function itemToTrade(item, lawdCd) {
  const getValue = (field) => Array.isArray(field) ? field[0] || '' : field || '';

  const aptNm = getValue(item.aptNm);
  const dealYear = getValue(item.dealYear);
  const dealMonth = (getValue(item.dealMonth) || '').toString().padStart(2, '0');
  const dealDay = (getValue(item.dealDay) || '').toString().padStart(2, '0');

  if (!dealYear || dealYear === '0' || dealYear.length < 4) return null;

  const priceText = getValue(item.dealAmount).toString().trim().replace(/,/g, '') || '0';
  const price = parseInt(priceText, 10);
  if (!price || price <= 0) return null;

  const area = parseFloat(getValue(item.excluUseAr).toString().trim() || '0');
  const floor = parseInt(getValue(item.floor).toString().trim() || '0', 10);
  const buildYear = parseInt(getValue(item.buildYear) || '0', 10);
  const umdNm = getValue(item.umdNm);
  const jibun = getValue(item.jibun).toString().trim();

  return {
    apartmentName: aptNm,
    region: umdNm ? `${lawdCd}_${umdNm}` : lawdCd,
    dong: umdNm,
    jibun,
    lawdCd,
    dealDate: new Date(`${dealYear}-${dealMonth}-${dealDay}`),
    area,
    floor,
    price,
    buildYear,
  };
}

/**
 * 거래 데이터를 MongoDB에 저장 (bulk upsert)
 */
async function saveTrades(trades) {
  if (trades.length === 0) return 0;

  const bulkOps = trades.map(trade => ({
    updateOne: {
      filter: {
        apartmentName: trade.apartmentName,
        dong: trade.dong,
        dealDate: trade.dealDate,
        area: trade.area,
        floor: trade.floor,
        price: trade.price,
      },
      update: { $set: trade },
      upsert: true,
    },
  }));

  try {
    const result = await Trade.bulkWrite(bulkOps, { ordered: false });
    return (result.upsertedCount || 0) + (result.modifiedCount || 0);
  } catch (err) {
    // duplicate key 등은 무시
    return 0;
  }
}

async function main() {
  console.log('=== 전국 실거래 데이터 수집 시작 ===');
  console.log(`수집 기간: 최근 ${MONTHS}개월\n`);

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB 연결 완료');

  const serviceKey = process.env.MOLIT_API_KEY;
  if (!serviceKey) {
    console.error('MOLIT_API_KEY가 설정되지 않았습니다.');
    process.exit(1);
  }

  // 수집할 지역코드 목록
  const regionCodes = await mongoose.connection.db.collection('regioncodes')
    .find({ isActive: true })
    .toArray();

  // 상위 시 코드와 레거시 코드 제외
  const targetCodes = regionCodes
    .filter(r => !PARENT_CODES.has(r.code) && !LEGACY_CODES.has(r.code))
    .map(r => ({ code: r.code, name: `${r.city} ${r.district}` }));

  console.log(`수집 대상: ${targetCodes.length}개 지역\n`);

  // 수집할 월 목록 생성
  const months = [];
  const today = new Date();
  for (let i = 0; i < MONTHS; i++) {
    const d = new Date(today);
    d.setMonth(today.getMonth() - i);
    months.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  let totalCollected = 0;
  let totalSaved = 0;
  let errorCount = 0;
  let processedRegions = 0;
  const startTime = Date.now();

  // 지역별로 배치 처리
  for (let i = 0; i < targetCodes.length; i += BATCH_SIZE) {
    const batch = targetCodes.slice(i, i + BATCH_SIZE);

    const batchPromises = batch.map(async (region) => {
      let regionTotal = 0;
      let regionSaved = 0;

      for (const dealYmd of months) {
        try {
          const items = await fetchTrades(serviceKey, region.code, dealYmd);

          if (items.length > 0) {
            const trades = items
              .map(item => itemToTrade(item, region.code))
              .filter(Boolean);

            const saved = await saveTrades(trades);
            regionTotal += trades.length;
            regionSaved += saved;
          }
        } catch (err) {
          errorCount++;
        }
      }

      return { region, total: regionTotal, saved: regionSaved };
    });

    const results = await Promise.all(batchPromises);

    for (const { region, total, saved } of results) {
      processedRegions++;
      totalCollected += total;
      totalSaved += saved;

      if (total > 0) {
        console.log(`  [${processedRegions}/${targetCodes.length}] ${region.name} (${region.code}): ${total}건 수집, ${saved}건 저장`);
      } else {
        process.stdout.write(`  [${processedRegions}/${targetCodes.length}] ${region.name}: 0건\r`);
      }
    }

    // 10개 지역마다 진행률 출력
    if (processedRegions % 10 === 0 || processedRegions === targetCodes.length) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
      const rate = (processedRegions / (elapsed || 1)).toFixed(1);
      const eta = ((targetCodes.length - processedRegions) / (rate || 1)).toFixed(0);
      console.log(`\n📊 진행: ${processedRegions}/${targetCodes.length} (${(processedRegions/targetCodes.length*100).toFixed(1)}%) | 수집: ${totalCollected}건, 저장: ${totalSaved}건 | 경과: ${elapsed}초 | ETA: ${eta}초\n`);
    }

    // 배치 간 딜레이
    if (i + BATCH_SIZE < targetCodes.length) {
      await new Promise(r => setTimeout(r, DELAY_BETWEEN_BATCHES));
    }
  }

  // 최종 통계
  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  const finalCount = await Trade.countDocuments();
  const regionCount = (await Trade.distinct('lawdCd')).length;

  console.log('\n=== 수집 완료 ===');
  console.log(`소요 시간: ${totalTime}초`);
  console.log(`수집 건수: ${totalCollected}건`);
  console.log(`저장 건수: ${totalSaved}건`);
  console.log(`에러 건수: ${errorCount}건`);
  console.log(`DB 총 거래: ${finalCount}건`);
  console.log(`수집된 지역: ${regionCount}개`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('수집 오류:', err);
  process.exit(1);
});
