/**
 * 전국 실거래 데이터 수집 서비스
 * - cronJobs.js에서 매시간 호출하여 과거 데이터를 3개월씩 수집
 * - AppConfig.tradeCollectionOffset으로 진행 상태 추적
 * - 최대 10년(120개월)까지 수집 후 자동 중단
 */
import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import mongoose from 'mongoose';
import Trade from '../models/Trade.js';
import AppConfig from '../models/AppConfig.js';
import logger from '../utils/logger.js';

const API_URL = 'http://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
const NUM_OF_ROWS = 1000;
const MAX_PAGES = 5;
const BATCH_SIZE = 2;              // 동시 API 호출 (서버 운영 중이므로 보수적)
const DELAY_BETWEEN_BATCHES = 2000;
const DELAY_BETWEEN_PAGES = 400;
const MONTHS_PER_RUN = 3;
const MAX_OFFSET_MONTHS = 120;     // 최대 10년

// 상위 시 코드 (하위 구에서 수집하므로 skip)
const PARENT_CODES = new Set([
  '41110', '41130', '41170', '41190', '41270', '41280', '41460', '41590',
  '43110', '44130', '52110', '47110', '48120',
]);

// 레거시 코드 (신 코드에서 수집하므로 skip)
const LEGACY_CODES = new Set([
  '42110', '42130', '42150', '42170', '42190', '42210', '42230',
  '42720', '42730', '42750', '42760', '42770', '42780', '42790',
  '42800', '42810', '42820', '42830',
  '45110', '45111', '45113', '45130', '45140', '45180', '45190',
  '45210', '45710', '45720', '45730', '45740', '45750', '45770',
  '45790', '45800', '47720',
]);

let _isCollecting = false;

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
        timeout: 15000,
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
    } catch {
      break;
    }
  }
  return allItems;
}

/**
 * API 아이템 → Trade 문서 변환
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
 * 거래 데이터 bulk upsert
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
  } catch {
    return 0;
  }
}

/**
 * 수집 대상 월 목록 생성
 * @param {number} offset - 현재로부터 몇 개월 전부터 시작
 * @param {number} count - 수집할 월 수
 */
function generateMonths(offset, count) {
  const months = [];
  const today = new Date();
  for (let i = offset; i < offset + count; i++) {
    const d = new Date(today);
    d.setMonth(today.getMonth() - i);
    months.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

/**
 * 수집 대상 지역코드 목록 로드 (DB에서)
 */
async function loadTargetCodes() {
  const regionCodes = await mongoose.connection.db.collection('regioncodes')
    .find({ isActive: true })
    .toArray();

  return regionCodes
    .filter(r => !PARENT_CODES.has(r.code) && !LEGACY_CODES.has(r.code))
    .map(r => ({ code: r.code, name: `${r.city} ${r.district}` }));
}

/**
 * 특정 기간의 전국 데이터 수집
 * @param {Array} targetCodes - [{code, name}]
 * @param {string} serviceKey - API 키
 * @param {string[]} months - ['202601', ...]
 */
async function collectForMonths(targetCodes, serviceKey, months) {
  let totalCollected = 0;
  let totalSaved = 0;
  let regionsWithData = 0;

  for (let i = 0; i < targetCodes.length; i += BATCH_SIZE) {
    const batch = targetCodes.slice(i, i + BATCH_SIZE);

    const batchPromises = batch.map(async (region) => {
      let regionTotal = 0;
      let regionSaved = 0;

      for (const dealYmd of months) {
        try {
          const items = await fetchTrades(serviceKey, region.code, dealYmd);
          if (items.length > 0) {
            const trades = items.map(item => itemToTrade(item, region.code)).filter(Boolean);
            const saved = await saveTrades(trades);
            regionTotal += trades.length;
            regionSaved += saved;
          }
        } catch {
          // skip
        }
      }

      return { total: regionTotal, saved: regionSaved };
    });

    const results = await Promise.all(batchPromises);
    for (const { total, saved } of results) {
      totalCollected += total;
      totalSaved += saved;
      if (total > 0) regionsWithData++;
    }

    if (i + BATCH_SIZE < targetCodes.length) {
      await new Promise(r => setTimeout(r, DELAY_BETWEEN_BATCHES));
    }
  }

  return { collected: totalCollected, saved: totalSaved, regionsWithData };
}

/**
 * 과거 데이터 수집 (메인 진입점)
 * AppConfig.tradeCollectionOffset을 기준으로 3개월씩 과거로 이동
 * cronJobs.js에서 매시간 호출
 */
export async function collectHistoricalBatch() {
  if (_isCollecting) {
    logger.info('[수집기] 이미 수집 중 - 이번 회차 건너뜀');
    return null;
  }

  _isCollecting = true;
  const startTime = Date.now();

  try {
    const serviceKey = process.env.MOLIT_API_KEY;
    if (!serviceKey) {
      logger.error('[수집기] MOLIT_API_KEY 미설정');
      return null;
    }

    // 현재 오프셋 읽기 (기본값 3 = 최근 3개월은 이미 수집됨)
    const offset = AppConfig.get('tradeCollectionOffset', 3);

    if (offset >= MAX_OFFSET_MONTHS) {
      logger.info(`[수집기] 최대 오프셋(${MAX_OFFSET_MONTHS}개월) 도달 - 과거 수집 완료 상태`);
      return { status: 'completed', offset };
    }

    const months = generateMonths(offset, MONTHS_PER_RUN);
    logger.info(`[수집기] 과거 데이터 수집 시작: ${months.join(', ')} (offset: ${offset}~${offset + MONTHS_PER_RUN - 1}개월 전)`);

    const targetCodes = await loadTargetCodes();
    const result = await collectForMonths(targetCodes, serviceKey, months);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    logger.info(
      `[수집기] 완료 (${elapsed}초): ${months.join(',')} | ` +
      `${result.collected.toLocaleString()}건 수집, ${result.saved.toLocaleString()}건 저장, ` +
      `${result.regionsWithData}/${targetCodes.length} 지역`
    );

    // 오프셋 업데이트
    const newOffset = offset + MONTHS_PER_RUN;
    await AppConfig.set(
      'tradeCollectionOffset',
      newOffset,
      `마지막: ${months.join(',')} | ${result.collected}건 | ${new Date().toISOString()}`
    );

    // DB 총 건수 로깅
    const totalTrades = await Trade.countDocuments();
    logger.info(`[수집기] DB 현황: 총 ${totalTrades.toLocaleString()}건`);

    // 데이터 희박 구간 감지 (5% 미만 지역만 데이터, 24개월 이상 수집한 경우)
    if (result.regionsWithData < targetCodes.length * 0.05 && offset > 24) {
      logger.info(`[수집기] 데이터 희박 구간 (${result.regionsWithData}개 지역만 데이터) - 수집 완료 처리`);
      await AppConfig.set('tradeCollectionOffset', MAX_OFFSET_MONTHS, '데이터 희박 구간 도달');
      return { status: 'completed_sparse', ...result, offset: newOffset };
    }

    return { status: 'ok', ...result, offset: newOffset, elapsed };

  } catch (error) {
    logger.error('[수집기] 과거 수집 오류:', error.message);
    return { status: 'error', error: error.message };
  } finally {
    _isCollecting = false;
  }
}

/**
 * 최신 데이터 갱신 (최근 3개월 리프레시)
 * 과거 수집 완료 후 매시간 최신 데이터 동기화용
 */
export async function refreshRecentData() {
  if (_isCollecting) {
    logger.info('[수집기] 이미 수집 중 - 리프레시 건너뜀');
    return null;
  }

  _isCollecting = true;
  const startTime = Date.now();

  try {
    const serviceKey = process.env.MOLIT_API_KEY;
    if (!serviceKey) return null;

    const months = generateMonths(0, 3);
    logger.info(`[수집기] 최신 데이터 리프레시: ${months.join(', ')}`);

    const targetCodes = await loadTargetCodes();
    const result = await collectForMonths(targetCodes, serviceKey, months);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    logger.info(
      `[수집기] 리프레시 완료 (${elapsed}초): ${result.collected.toLocaleString()}건 수집, ${result.saved.toLocaleString()}건 신규`
    );

    return { status: 'ok', ...result, elapsed };
  } catch (error) {
    logger.error('[수집기] 리프레시 오류:', error.message);
    return { status: 'error', error: error.message };
  } finally {
    _isCollecting = false;
  }
}

/**
 * 현재 수집 상태 확인
 */
export function getCollectionStatus() {
  const offset = AppConfig.get('tradeCollectionOffset', 3);
  return {
    isCollecting: _isCollecting,
    currentOffset: offset,
    maxOffset: MAX_OFFSET_MONTHS,
    isCompleted: offset >= MAX_OFFSET_MONTHS,
    monthsCollected: offset,
  };
}

export default { collectHistoricalBatch, refreshRecentData, getCollectionStatus };
