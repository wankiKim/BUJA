/**
 * 누락된 지역 데이터 수집 스크립트
 * 전북 52xxx, 부천 구코드, 화성 하위코드
 */
import mongoose from 'mongoose';
import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../../.env') });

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

const Trade = mongoose.models.Trade || mongoose.model('Trade', tradeSchema);

const MONTHS = parseInt(process.env.MONTHS || '3', 10);
const NUM_OF_ROWS = 1000;
const MAX_PAGES = 5;
const API_URL = 'http://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';

// 수집 대상 코드
const TARGET_CODES = [
  // 전북 52xxx
  { code: '52111', name: '전북 완산구' },
  { code: '52113', name: '전북 덕진구' },
  { code: '52130', name: '전북 군산시' },
  { code: '52140', name: '전북 익산시' },
  { code: '52180', name: '전북 정읍시' },
  { code: '52190', name: '전북 남원시' },
  { code: '52210', name: '전북 김제시' },
  { code: '52710', name: '전북 완주군' },
  { code: '52720', name: '전북 진안군' },
  { code: '52730', name: '전북 무주군' },
  { code: '52740', name: '전북 장수군' },
  { code: '52750', name: '전북 임실군' },
  { code: '52770', name: '전북 순창군' },
  { code: '52790', name: '전북 고창군' },
  { code: '52800', name: '전북 부안군' },
  // 부천 구 코드
  { code: '41192', name: '경기 부천원미구' },
  { code: '41194', name: '경기 부천소사구' },
  { code: '41196', name: '경기 부천오정구' },
  // 화성 하위 코드
  { code: '41591', name: '경기 화성동부' },
  { code: '41593', name: '경기 화성서부' },
  { code: '41595', name: '경기 화성남부' },
];

async function fetchTrades(serviceKey, lawdCd, dealYmd) {
  const allItems = [];
  for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
    try {
      const fullUrl = `${API_URL}?serviceKey=${serviceKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=${NUM_OF_ROWS}&pageNo=${pageNo}`;
      const response = await axios.get(fullUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 10000 });
      let result;
      const xmlData = response.data;
      if (typeof xmlData === 'object' && xmlData.response) result = xmlData;
      else if (typeof xmlData === 'string') {
        if (xmlData.includes('Request Blocked')) return allItems;
        result = await parseStringPromise(xmlData);
      } else return allItems;

      const totalCount = parseInt(result?.response?.body?.totalCount || result?.response?.body?.[0]?.totalCount?.[0] || '0', 10);
      let items = result?.response?.body?.items?.item || result?.response?.body?.[0]?.items?.[0]?.item || [];
      if (!Array.isArray(items) && items) items = [items];
      allItems.push(...items);
      if (allItems.length >= totalCount || items.length < NUM_OF_ROWS) break;
      await new Promise(r => setTimeout(r, 300));
    } catch { break; }
  }
  return allItems;
}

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
    apartmentName: aptNm, region: umdNm ? `${lawdCd}_${umdNm}` : lawdCd,
    dong: umdNm, jibun, lawdCd,
    dealDate: new Date(`${dealYear}-${dealMonth}-${dealDay}`),
    area, floor, price, buildYear,
  };
}

async function saveTrades(trades) {
  if (trades.length === 0) return 0;
  const bulkOps = trades.map(trade => ({
    updateOne: {
      filter: { apartmentName: trade.apartmentName, dong: trade.dong, dealDate: trade.dealDate, area: trade.area, floor: trade.floor, price: trade.price },
      update: { $set: trade }, upsert: true,
    },
  }));
  try {
    const result = await Trade.bulkWrite(bulkOps, { ordered: false });
    return (result.upsertedCount || 0) + (result.modifiedCount || 0);
  } catch { return 0; }
}

async function main() {
  console.log('=== 누락 지역 데이터 수집 ===');
  console.log(`대상: ${TARGET_CODES.length}개 지역, 기간: ${MONTHS}개월\n`);

  await mongoose.connect(process.env.MONGODB_URI);
  const serviceKey = process.env.MOLIT_API_KEY;

  const months = [];
  const today = new Date();
  for (let i = 0; i < MONTHS; i++) {
    const d = new Date(today);
    d.setMonth(today.getMonth() - i);
    months.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  let totalCollected = 0, totalSaved = 0;

  for (let i = 0; i < TARGET_CODES.length; i++) {
    const region = TARGET_CODES[i];
    let regionTotal = 0, regionSaved = 0;

    for (const dealYmd of months) {
      const items = await fetchTrades(serviceKey, region.code, dealYmd);
      if (items.length > 0) {
        const trades = items.map(item => itemToTrade(item, region.code)).filter(Boolean);
        const saved = await saveTrades(trades);
        regionTotal += trades.length;
        regionSaved += saved;
      }
      await new Promise(r => setTimeout(r, 500));
    }

    totalCollected += regionTotal;
    totalSaved += regionSaved;
    console.log(`[${i + 1}/${TARGET_CODES.length}] ${region.name} (${region.code}): ${regionTotal}건 수집, ${regionSaved}건 저장`);
  }

  const finalCount = await Trade.countDocuments();
  const regionCount = (await Trade.distinct('lawdCd')).length;

  console.log('\n=== 수집 완료 ===');
  console.log(`수집: ${totalCollected}건, 저장: ${totalSaved}건`);
  console.log(`DB 총 거래: ${finalCount}건, 지역 수: ${regionCount}개`);

  await mongoose.disconnect();
}

main().catch(err => { console.error('오류:', err); process.exit(1); });
