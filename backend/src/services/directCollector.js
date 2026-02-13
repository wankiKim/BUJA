import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import Trade from '../models/Trade.js';
import logger from '../utils/logger.js';

/**
 * 법정동코드로 직접 데이터 수집 (전국 데이터 수집용)
 */
export const collectByLawdCd = async (regionName, lawdCd, months = 18) => {
  try {
    logger.info(`[수집 시작] ${regionName} (${lawdCd}), ${months}개월`);

    const serviceKey = process.env.MOLIT_API_KEY;
    if (!serviceKey) {
      return { success: false, error: 'MOLIT_API_KEY 미설정' };
    }

    const url = 'http://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
    const allTrades = [];
    const today = new Date();

    // API 요청 (배치 방식)
    const apiRequests = [];
    for (let i = 0; i < months; i++) {
      const targetDate = new Date(today);
      targetDate.setMonth(today.getMonth() - i);
      const dealYmd = `${targetDate.getFullYear()}${String(targetDate.getMonth() + 1).padStart(2, '0')}`;

      apiRequests.push(
        (async () => {
          try {
            const fullUrl = `${url}?serviceKey=${serviceKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=1000&pageNo=1`;

            const response = await axios.get(fullUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0',
              },
              timeout: 5000,
            });

            let result;
            const xmlData = response.data;

            if (typeof xmlData === 'object' && xmlData.response) {
              result = xmlData;
            } else if (typeof xmlData === 'string') {
              result = await parseStringPromise(xmlData);
            } else {
              return [];
            }

            let items = result?.response?.body?.items?.item || result?.response?.body?.[0]?.items?.[0]?.item || [];

            if (!Array.isArray(items) && items) {
              items = [items];
            }

            const trades = [];
            for (const item of items) {
              const getValue = (field) => (Array.isArray(field) ? field[0] || '' : field || '');

              const dealYear = getValue(item.dealYear) || '';
              if (!dealYear || dealYear === '0' || dealYear.length < 4) {
                continue;
              }

              const priceText = getValue(item.dealAmount).toString().trim().replace(/,/g, '') || '0';
              const priceVal = parseInt(priceText, 10);

              const areaText = getValue(item.excluUseAr).toString().trim() || '0';
              const areaVal = parseFloat(areaText);

              const floorText = getValue(item.floor).toString().trim() || '0';
              const floorVal = parseInt(floorText, 10);

              const buildYear = parseInt(getValue(item.buildYear) || '0', 10);
              const dealMonth = (getValue(item.dealMonth) || '').toString().padStart(2, '0');
              const dealDay = (getValue(item.dealDay) || '').toString().padStart(2, '0');

              trades.push({
                name: getValue(item.aptNm),
                date: `${dealYear}-${dealMonth}-${dealDay}`,
                price: priceVal,
                area: areaVal,
                floor: floorVal,
                build_year: buildYear,
                dong: getValue(item.umdNm),
                jibun: getValue(item.jibun).toString().trim(),
              });
            }

            return trades;
          } catch (error) {
            logger.debug(`API 오류 (${lawdCd}, ${dealYmd}): ${error.message}`);
            return [];
          }
        })()
      );
    }

    // 배치 실행
    const BATCH_SIZE = 5;
    const results = [];
    for (let i = 0; i < apiRequests.length; i += BATCH_SIZE) {
      const batch = apiRequests.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(batch);
      results.push(...batchResults);

      if (i + BATCH_SIZE < apiRequests.length) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    for (const trades of results) {
      allTrades.push(...trades);
    }

    if (allTrades.length === 0) {
      logger.debug(`[데이터 없음] ${regionName}: 0건`);
      return { success: true, saved: 0, skipped: 0 };
    }

    // DB 저장
    let savedCount = 0;
    let skippedCount = 0;

    const batchSize = 100;
    for (let i = 0; i < allTrades.length; i += batchSize) {
      const batch = allTrades.slice(i, i + batchSize);
      const operations = [];

      for (const trade of batch) {
        const dealDate = new Date(trade.date);
        if (isNaN(dealDate.getTime())) {
          skippedCount++;
          continue;
        }

        operations.push({
          updateOne: {
            filter: {
              apartmentName: trade.name,
              dong: trade.dong,
              area: trade.area,
              price: trade.price,
              floor: trade.floor,
              dealDate: dealDate,
            },
            update: {
              $set: {
                apartmentName: trade.name,
                region: regionName,
                dong: trade.dong,
                lawdCd: lawdCd,
                jibun: trade.jibun,
                area: trade.area,
                price: trade.price,
                floor: trade.floor,
                buildYear: trade.build_year,
                dealDate: dealDate,
                updatedAt: new Date(),
              },
              $setOnInsert: {
                createdAt: new Date(),
              },
            },
            upsert: true,
          },
        });
      }

      if (operations.length > 0) {
        try {
          const result = await Trade.bulkWrite(operations, { ordered: false });
          savedCount += result.upsertedCount + result.modifiedCount;
        } catch (bulkError) {
          if (bulkError.code === 11000) {
            skippedCount += batch.length;
          } else {
            logger.error(`배치 저장 오류 (${regionName}):`, bulkError.message);
            skippedCount += batch.length;
          }
        }
      }
    }

    logger.info(`[수집 완료] ${regionName}: ${allTrades.length}건 → ${savedCount}건 저장`);

    return {
      success: true,
      total: allTrades.length,
      saved: savedCount,
      skipped: skippedCount,
    };
  } catch (error) {
    logger.error(`[수집 예외] ${regionName}:`, error.message);
    return { success: false, error: error.message };
  }
};

export default { collectByLawdCd };
