import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import logger from '../utils/logger.js';
import RegionCode from '../models/RegionCode.js';

/**
 * 지역명으로 지역 코드 찾기 (DB 기반)
 * @returns {string|null} 단일 코드 (첫 번째 매칭)
 */
export const findRegionCode = (query) => {
  return RegionCode.findCode(query);
};

/**
 * 지역명으로 지역 코드 목록 찾기 (DB 기반)
 * "수원" → ['41111','41113','41115','41117']
 * @returns {string[]|null}
 */
export const findRegionCodes = (query) => {
  return RegionCode.findCodes(query);
};

/**
 * 국토교통부 실거래가 API 호출
 */
export const getApartmentTrades = async (regionName, apartmentName = null, months = 12) => {
  try {
    // 1. 지역 코드 결정 (DB 기반 - 다중 코드 지원)
    let targetLawdCds = findRegionCodes(regionName);
    if (!targetLawdCds && apartmentName) {
      targetLawdCds = findRegionCodes(apartmentName);
    }

    if (!targetLawdCds || targetLawdCds.length === 0) {
      return { error: `'${regionName}' 지역 코드를 찾을 수 없습니다.` };
    }

    const lawdCd = targetLawdCds[0];

    // Rate limit 방지: 다중 지역 검색시 개월수 자동 조정
    let adjustedMonths = months;
    if (targetLawdCds.length > 2) {
      adjustedMonths = Math.min(12, months); // 최대 12개월로 제한
      logger.info(`[Rate Limit 최적화] ${targetLawdCds.length}개 지역 검색 -> ${months}개월을 ${adjustedMonths}개월로 조정`);
    }

    // 2. 필터링용 '동/읍/면' 이름 자동 추출 (패턴 기반)
    let targetDong = null;
    let searchText = '';
    let actualAptName = apartmentName;

    // 행정구역 전용 검색 처리
    if (apartmentName && apartmentName.startsWith('__LOCATION_ONLY__')) {
      const fullQuery = apartmentName.replace('__LOCATION_ONLY__', '');
      searchText = fullQuery;
      actualAptName = null; // 아파트명 필터 비활성화
      logger.info(`[행정구역 검색] 전체 쿼리: "${fullQuery}"`);
    } else {
      searchText = `${regionName} ${apartmentName || ''}`;
      actualAptName = apartmentName;
    }

    // 패턴 기반 구/동/읍/면 자동 추출
    // "영통동", "두정동", "역삼동" 등에서 "동" 앞의 이름 추출
    // "용인 수지구 죽전동" → "죽전" (마지막 "동"을 사용)
    // "수원 영통구" → "영통구" 감지 → 동 필터 비활성화 (구 전체 검색)
    // "천안 성환읍" → "성환"
    const dongPattern = /([가-힣]+)(구|동|읍|면)(?:\s|$)/g;
    const matches = [...searchText.matchAll(dongPattern)];

    if (matches.length > 0) {
      // 가장 마지막에 나타나는 구/동/읍/면을 사용 (더 구체적인 위치)
      const lastMatch = matches[matches.length - 1];
      const locationName = lastMatch[1]; // "영통"
      const locationType = lastMatch[2]; // "구", "동", "읍", "면"

      // "구" 단위 검색인 경우 동 필터 비활성화 (구 전체 검색)
      if (locationType === '구') {
        targetDong = null;
        logger.info(`[구 필터] "${locationName}"구 감지 - 동 필터 비활성화 (구 전체 검색)`);
      } else {
        // "동", "읍", "면"인 경우 필터 적용
        targetDong = locationName;
        logger.info(`[동 필터] "${targetDong}"${locationType} 자동 감지`);
      }
    }

    // 3. 아파트명 정제 - 여러 변형 키워드 생성
    const targetKeywords = [];

    // 행정구역 전용 검색(actualAptName === null)인 경우 키워드 필터링 건너뛰기
    if (actualAptName) {
      // 원본 정제 (지역명과 "아파트" 제거)
      let cleanTarget = actualAptName
        .replace('아파트', '')
        .replace(regionName, '')
        .trim();

      // 동 이름 제거 버전도 생성 (하지만 원본도 유지)
      let cleanTargetWithoutDong = cleanTarget;
      if (targetDong) {
        cleanTargetWithoutDong = cleanTarget
          .replace(new RegExp(targetDong + '동', 'g'), '')
          .replace(new RegExp(targetDong, 'g'), '')
          .trim();
      }

      // 여러 변형 키워드 생성
      const addKeywordVariations = (text) => {
        if (!text) return;

        const noSpace = text.replace(/ /g, '');
        if (noSpace) targetKeywords.push(noSpace);
        if (text !== noSpace) targetKeywords.push(text);

        // 단어 단위 분리
        const words = text.split(/\s+/).filter(w => w.length > 0);
        if (words.length > 1) {
          targetKeywords.push(words.join('')); // 모든 단어 붙이기
          // 마지막 단어 (단, 너무 짧으면 제외)
          const lastWord = words[words.length - 1];
          if (lastWord.length >= 2) {
            targetKeywords.push(lastWord);
          }
        }
      };

      // 복합 브랜드명 분리 (예: "푸르지오자이" -> ["푸르지오", "자이"])
      const brandPatterns = [
        { pattern: /푸르지오자이/i, parts: ['푸르지오', '자이'] },
        { pattern: /자이푸르지오/i, parts: ['자이', '푸르지오'] },
        { pattern: /힐스테이트자이/i, parts: ['힐스테이트', '자이'] },
        { pattern: /래미안자이/i, parts: ['래미안', '자이'] },
      ];

      const noSpaceTarget = cleanTarget.replace(/ /g, '');
      let isBrandMatch = false;

      for (const { pattern, parts } of brandPatterns) {
        if (pattern.test(noSpaceTarget)) {
          logger.info(`[복합 브랜드 감지] "${noSpaceTarget}" -> OR 조건: ${parts.join(' OR ')}`);
          targetKeywords.push(...parts);
          isBrandMatch = true;
          break;
        }
      }

      // 복합 브랜드가 아닌 경우 일반 키워드 생성
      if (!isBrandMatch) {
        // 1. 동 이름 포함 버전 (예: "두정SK", "불당센트럴푸르지오")
        addKeywordVariations(cleanTarget);

        // 2. 동 이름 제거 버전 (예: "SK VIEW", "센트럴푸르지오")
        if (cleanTargetWithoutDong !== cleanTarget) {
          addKeywordVariations(cleanTargetWithoutDong);
        }

        // 3. Fallback: 원본 그대로
        if (targetKeywords.length === 0) {
          targetKeywords.push(actualAptName.replace(/ /g, ''));
        }
      }

      // 중복 제거
      const uniqueKeywords = [...new Set(targetKeywords)].filter(k => k && k.length >= 2);
      targetKeywords.length = 0;
      targetKeywords.push(...uniqueKeywords);
    }

    logger.info(`[검색] 지역: ${targetLawdCds.join(',')}, 동필터: ${targetDong}, 키워드(OR): [${targetKeywords.join(' OR ')}]`);

    // 4. API 설정
    const serviceKey = process.env.MOLIT_API_KEY;
    if (!serviceKey) {
      return { error: 'MOLIT_API_KEY가 설정되지 않았습니다.' };
    }

    const url = 'http://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
    const allTrades = [];
    const today = new Date();

    // 5. API 호출 (최근 N개월) - 병렬 처리로 최적화
    const apiRequests = [];

    for (const code of targetLawdCds) {
      for (let i = 0; i < adjustedMonths; i++) {
        const targetDate = new Date(today);
        targetDate.setMonth(today.getMonth() - i);
        const dealYmd = `${targetDate.getFullYear()}${String(targetDate.getMonth() + 1).padStart(2, '0')}`;

        // API 요청을 즉시 실행하지 않고 Promise로 수집
        apiRequests.push(
          (async () => {
            try {
              const NUM_OF_ROWS = 1000;
              const MAX_PAGES = 5; // 안전장치: 최대 5페이지 (5000건)
              let allItems = [];
              let totalCount = 0;

              for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
              // URL 직접 생성 (axios 자동 인코딩 방지)
              const fullUrl = `${url}?serviceKey=${serviceKey}&LAWD_CD=${code}&DEAL_YMD=${dealYmd}&numOfRows=${NUM_OF_ROWS}&pageNo=${pageNo}`;

              const requestConfig = {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                },
                timeout: 5000,
              };

              // 첫 번째 요청만 URL 로깅
              if (i === 0 && code === targetLawdCds[0] && pageNo === 1) {
                logger.info(`[TEST] API URL: ${fullUrl.substring(0, 200)}`);
              }

              const response = await axios.get(fullUrl, requestConfig);

              let result;
              const xmlData = response.data;

              // axios가 자동으로 파싱한 경우 (object) vs XML 문자열인 경우
              if (typeof xmlData === 'object' && xmlData.response) {
                // 이미 파싱된 객체 - 바로 사용
                result = xmlData;
              } else if (typeof xmlData === 'string') {
                // XML 문자열 - 파싱 필요
                if (xmlData.includes('<!DOCTYPE') && xmlData.includes('Request Blocked')) {
                  logger.error(`API 차단됨 (${code}, ${dealYmd}): Request Blocked 응답 받음`);
                  break;
                }
                result = await parseStringPromise(xmlData);
              } else {
                logger.error(`예상하지 못한 응답 타입: ${typeof xmlData}`);
                break;
              }

              // API 응답 코드 확인
              const resultCode = result?.response?.header?.resultCode
                || result?.response?.header?.[0]?.resultCode?.[0]
                || 'unknown';
              const resultMsg = result?.response?.header?.resultMsg
                || result?.response?.header?.[0]?.resultMsg?.[0]
                || 'unknown';

              // 첫 번째 요청만 응답 코드 로깅
              if (i === 0 && code === targetLawdCds[0] && pageNo === 1) {
                logger.info(`[API 응답코드] resultCode=${resultCode}, resultMsg=${resultMsg}`);
              }

              // totalCount 확인
              totalCount = parseInt(
                result?.response?.body?.totalCount
                || result?.response?.body?.[0]?.totalCount?.[0]
                || '0', 10);

              // XML 파서가 배열로 감싸는 경우를 처리
              let items = result?.response?.body?.items?.item
                || result?.response?.body?.[0]?.items?.[0]?.item
                || [];

              // 단일 item인 경우 배열로 변환
              if (!Array.isArray(items) && items) {
                items = [items];
              }

              allItems.push(...items);

              // 다음 페이지가 필요한지 확인
              if (allItems.length >= totalCount || items.length < NUM_OF_ROWS) {
                break;
              }

              // 페이지네이션 로깅
              logger.info(`[페이지네이션] ${code}, ${dealYmd}: page ${pageNo}, ${allItems.length}/${totalCount}건`);

              // Rate limit 방지
              await new Promise(resolve => setTimeout(resolve, 200));
              } // end pagination loop

              const items = allItems;

              // 디버그: API 응답 로깅
              logger.info(`[API 응답] ${code}, ${dealYmd}: totalCount=${totalCount}, items=${items.length}건`);
              if (items.length > 0) {
                const getValue = (field) => Array.isArray(field) ? field[0] || '' : field || '';
                const sampleNames = items.slice(0, 5).map(item => getValue(item.aptNm));
                logger.info(`[샘플 아파트] ${sampleNames.join(', ')}`);

                // 동 필터 디버깅: umdNm 값 확인
                if (targetDong) {
                  const sampleDongs = items.slice(0, 5).map(item => getValue(item.umdNm));
                  const uniqueDongs = [...new Set(items.map(item => getValue(item.umdNm)))];
                  logger.info(`[DEBUG 동] 샘플: ${sampleDongs.join(', ')} | 전체: ${uniqueDongs.slice(0, 10).join(', ')}`);
                }
              }

              const trades = [];
              let totalItems = items.length;
              let keywordFiltered = 0;
              let dongFiltered = 0;
              let matched = 0;

              for (const item of items) {
                // 이미 파싱된 객체 vs xml2js 파싱 결과 처리
                const getValue = (field) => {
                  if (Array.isArray(field)) return field[0] || ''; // xml2js 결과
                  return field || ''; // 이미 파싱된 객체
                };

                const aptNm = getValue(item.aptNm);
                const aptNmClean = aptNm.replace(/ /g, '');

                // 키워드 매칭 (아파트명이 지정된 경우에만)
                // OR 조건: 하나라도 매칭되면 포함
                if (apartmentName && targetKeywords && targetKeywords.length > 0) {
                  const matchedKw = targetKeywords.find(kw => kw && aptNmClean.includes(kw));
                  if (!matchedKw) {
                    keywordFiltered++;
                    continue;
                  }
                }

                // 동(Dong) 필터링 (정규화: "두정" ↔ "두정동" 모두 매칭)
                const umdNm = getValue(item.umdNm);
                if (targetDong) {
                  const normalizedDong = targetDong.replace(/(동|읍|면)$/, '');
                  const normalizedUmd = umdNm.replace(/(동|읍|면)$/, '');
                  if (normalizedUmd !== normalizedDong && !umdNm.includes(targetDong) && !normalizedUmd.includes(normalizedDong)) {
                    dongFiltered++;
                    continue;
                  }
                }

                try {
                  const priceText = getValue(item.dealAmount).toString().trim().replace(/,/g, '') || '0';
                  const priceVal = parseInt(priceText, 10);

                  const areaText = getValue(item.excluUseAr).toString().trim() || '0';
                  const areaVal = parseFloat(areaText);

                  const floorText = getValue(item.floor).toString().trim() || '0';
                  const floorVal = parseInt(floorText, 10);

                  const buildYear = parseInt(getValue(item.buildYear) || '0', 10);
                  const dealYear = getValue(item.dealYear) || '';
                  const dealMonth = (getValue(item.dealMonth) || '').toString().padStart(2, '0');
                  const dealDay = (getValue(item.dealDay) || '').toString().padStart(2, '0');

                  // 날짜 유효성 검사 - 연도가 없으면 거래 데이터 제외
                  if (!dealYear || dealYear === '0' || dealYear.length < 4) {
                    continue;
                  }

                  trades.push({
                    name: aptNm,
                    date: `${dealYear}-${dealMonth}-${dealDay}`,
                    price: priceVal,
                    area: areaVal,
                    floor: floorVal,
                    build_year: buildYear,
                    dong: umdNm,
                    jibun: getValue(item.jibun).toString().trim(),
                  });
                  matched++;

                } catch (err) {
                  continue;
                }
              }

              // 필터링 통계 로깅
              if (apartmentName && totalItems > 0) {
                logger.info(`[필터링 통계] ${code}, ${dealYmd}: 총 ${totalItems}건 → 키워드필터 ${keywordFiltered}건 제거, 동필터 ${dongFiltered}건 제거 → ${matched}건 매칭`);
              }

              return trades;

            } catch (error) {
              logger.error(`API 호출 오류 (${code}, ${dealYmd}): ${error.message || 'No message'}`);
              if (error.response) {
                logger.error(`  Response Status: ${error.response.status}`);
                logger.error(`  Response Data: ${typeof error.response.data === 'string' ? error.response.data.substring(0, 300) : JSON.stringify(error.response.data).substring(0, 300)}`);
              } else if (error.request) {
                logger.error(`  No response received. Error code: ${error.code}`);
              } else {
                logger.error(`  Error details: ${JSON.stringify(error, null, 2).substring(0, 500)}`);
              }
              return [];
            }
          })()
        );
      }
    }

    // API 요청을 제한된 병렬 실행 (rate limit 방지)
    logger.info(`[병렬 요청] ${apiRequests.length}개의 API 요청 시작 (동시 최대 5개)...`);
    const results = [];
    const BATCH_SIZE = 5; // 동시에 최대 5개씩만 실행

    for (let i = 0; i < apiRequests.length; i += BATCH_SIZE) {
      const batch = apiRequests.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(batch);
      results.push(...batchResults);

      // 다음 배치 전에 대기 (rate limit 방지)
      if (i + BATCH_SIZE < apiRequests.length) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    // 결과 병합
    for (const trades of results) {
      allTrades.push(...trades);
    }

    logger.info(`[1차 필터링 완료] ${allTrades.length}건 수집됨`);

    // 키워드 필터링으로 결과가 너무 적으면, 동 필터만 다시 적용 (fallback)
    // 단, 행정구역 전용 검색(actualAptName === null)인 경우는 fallback 하지 않음
    if (allTrades.length < 5 && actualAptName && targetDong) {
      logger.info(`[Fallback] 키워드 매칭 결과가 부족하여 동 필터만 재적용`);

      const fallbackTrades = [];
      for (const trades of results) {
        for (const trade of trades) {
          // 이미 추가된 거래는 제외
          const isDuplicate = allTrades.some(t =>
            t.date === trade.date && t.price === trade.price &&
            t.floor === trade.floor && t.area === trade.area
          );
          if (!isDuplicate) {
            fallbackTrades.push(trade);
          }
        }
      }

      // 동 필터만 적용해서 재수집 (키워드 무시)
      for (let i = 0; i < apiRequests.length; i += BATCH_SIZE) {
        const batch = apiRequests.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map(async (promise) => {
            // 여기서는 이미 실행된 promise의 결과를 사용할 수 없으므로
            // 원본 results에서 동 필터만 적용
            return [];
          })
        );
      }

      // 간단한 방법: apartmentName을 null로 설정하고 재귀 호출
      logger.info(`[Fallback] 아파트명 없이 재검색: ${regionName}, 동: ${targetDong}`);
      const fallbackResult = await getApartmentTrades(regionName, null, adjustedMonths);
      if (!fallbackResult.error && fallbackResult.length > 0) {
        logger.info(`[Fallback 완료] ${fallbackResult.length}건 수집됨`);
        return fallbackResult;
      }
    }

    // 6. 중복 제거 및 정렬
    const uniqueTrades = [];
    const seen = new Set();

    allTrades.sort((a, b) => new Date(b.date) - new Date(a.date));

    for (const trade of allTrades) {
      const key = `${trade.date}-${trade.price}-${trade.floor}-${trade.area}`;
      if (!seen.has(key)) {
        uniqueTrades.push(trade);
        seen.add(key);
      }
    }

    logger.info(`[완료] ${uniqueTrades.length}건 수집됨`);
    return uniqueTrades;

  } catch (error) {
    logger.error('getApartmentTrades error:', error);
    return { error: error.message };
  }
};

export default {
  getApartmentTrades,
  findRegionCode,
  findRegionCodes,
};
