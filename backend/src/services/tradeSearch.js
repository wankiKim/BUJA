import Trade from '../models/Trade.js';
import logger from '../utils/logger.js';
import { getApartmentTrades, findRegionCode, findRegionCodes } from './molitAPI.js';
import AppConfig from '../models/AppConfig.js';

/**
 * RegExp 특수문자 이스케이프
 */
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 한글 초성 추출
 */
const CHOSUNG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

function getChosung(str) {
  return str.split('').map(char => {
    const code = char.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const index = Math.floor((code - 0xAC00) / 588);
      return CHOSUNG[index];
    }
    return char;
  }).join('');
}

function isChosung(str) {
  return /^[ㄱ-ㅎ]+$/.test(str);
}

/**
 * 거래 데이터를 MongoDB에 저장 (bulk upsert)
 * @param {Array} trades - 거래 데이터 배열
 * @param {string} regionName - 지역명 (예: "수원", "서울")
 * @param {string} lawdCd - 법정동 코드 (예: "41110")
 * @returns {Promise<number>} - 저장된 건수
 */
async function saveTradesToDB(trades, regionName, lawdCd) {
  if (!trades || trades.length === 0) {
    return 0;
  }

  try {
    // 거래 데이터를 MongoDB 스키마 형식으로 변환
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
            region: regionName || lawdCd, // 지역명 우선, 없으면 코드
            dong: trade.dong,
            jibun: trade.jibun || '',
            lawdCd: lawdCd || regionName, // 법정동 코드 저장
            dealDate: new Date(trade.date),
            area: trade.area,
            floor: trade.floor,
            price: trade.price,
            buildYear: trade.build_year || 0,
          },
        },
        upsert: true, // 존재하지 않으면 삽입, 존재하면 업데이트
      },
    }));

    // Bulk write 실행
    const result = await Trade.bulkWrite(bulkOps, { ordered: false });

    const insertedCount = result.upsertedCount || 0;
    const modifiedCount = result.modifiedCount || 0;
    const totalAffected = insertedCount + modifiedCount;

    logger.info(`[DB 저장] ${trades.length}건 중 ${insertedCount}건 신규 삽입, ${modifiedCount}건 업데이트`);

    return totalAffected;
  } catch (error) {
    logger.error('[DB 저장 오류]:', error);
    return 0;
  }
}

/**
 * n-gram 생성 (2-gram, 3-gram)
 */
function generateNgrams(str, n = 2) {
  const ngrams = [];
  const cleaned = str.replace(/\s+/g, '');

  if (cleaned.length < n) return [];

  for (let i = 0; i <= cleaned.length - n; i++) {
    ngrams.push(cleaned.substring(i, i + n));
  }

  return ngrams;
}

/**
 * DB에서 거래 데이터 검색
 * @param {string} query - 검색어 (예: "서울 대치동 은마", "천안 두정SK")
 * @param {number} months - 검색 기간 (개월)
 * @returns {Promise<Array>} - 거래 데이터 배열
 */
export const searchTrades = async (query, months = 18) => {
  try {
    // 입력 길이 제한
    if (query && query.length > 100) {
      query = query.substring(0, 100);
    }

    logger.info(`[DB 검색] 검색어: "${query}", 기간: ${months}개월`);

    // 검색어 파싱
    let { region, gu, dong, apartmentName, lastWord } = parseQuery(query);

    logger.info(`[DB 검색] 파싱 결과 - 지역: ${region}, 구: ${gu}, 동: ${dong}, 아파트: ${apartmentName}, 마지막단어: ${lastWord}`);

    // === 지역명 감지: 접미사 없는 지역명 처리 ===
    // "영통", "동탄", "잠실" 같이 동/구 접미사 없이 사용된 지역명 감지
    let areaLawdCodes = null;
    if (apartmentName && !dong && !gu) {
      const aptParts = apartmentName.trim().split(/\s+/);
      const firstWord = aptParts[0];

      if (firstWord.length >= 2 && firstWord.length <= 4) {
        const areaCodes = findRegionCodes(firstWord);
        if (areaCodes && areaCodes.length > 0) {
          areaLawdCodes = areaCodes;
          logger.info(`[지역명 감지] "${firstWord}" → 지역코드: [${areaCodes.join(',')}]`);

          if (aptParts.length === 1) {
            // 단일 단어: "영통", "동탄" → 지역 전체 검색
            apartmentName = null;
            lastWord = null;
          } else {
            // 복합: "잠실 엘스" → 잠실=지역, 엘스=아파트
            dong = firstWord;
            apartmentName = aptParts.slice(1).join(' ');
            lastWord = aptParts[aptParts.length - 1];
            logger.info(`[지역명 분리] 동: ${dong}, 아파트: ${apartmentName}`);
          }
        }
      }
    }

    // 날짜 필터 (최근 N개월)
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);

    // === lawdCd 기반 필터링 (region 정규식 대신) ===
    const baseConditions = {
      dealDate: { $gte: startDate },
    };

    if (areaLawdCodes) {
      // 특정 지역 감지됨 (영통, 동탄, 잠실 등)
      baseConditions.lawdCd = { $in: areaLawdCodes };
    } else if (region) {
      const regionCodes = findRegionCodes(region);
      if (regionCodes && regionCodes.length > 0) {
        baseConditions.lawdCd = { $in: regionCodes };
      }
    }

    let trades = [];
    let searchStrategy = 'default';

    // 초성 검색 처리 (예: "ㅇㅅㄹㅋ")
    if (apartmentName && isChosung(apartmentName)) {
      logger.info(`[초성 검색] "${apartmentName}"`);

      // 모든 거래를 가져와서 초성 매칭
      const allTrades = await Trade.find(baseConditions)
        .sort({ dealDate: -1 })
        .limit(5000)
        .lean()
        .exec();

      // 초성 매칭 필터링
      trades = allTrades.filter(trade => {
        const tradeChosung = getChosung(trade.apartmentName);
        return tradeChosung.includes(apartmentName);
      });

      searchStrategy = 'chosung';
      logger.info(`[초성 검색] ${trades.length}건 발견`);
    }
    // 우선순위 검색 전략
    else if (apartmentName && gu) {
      // 구 코드 해석 (lawdCd 기반)
      const guCodes = findRegionCodes(`${region}${gu}`) || findRegionCodes(gu);
      const guFilter = guCodes && guCodes.length > 0
        ? { lawdCd: { $in: guCodes } }
        : {};

      // 전략 1: 구 + 마지막 단어로 검색
      if (lastWord) {
        const strategy1Conditions = {
          ...baseConditions,
          ...guFilter,
          apartmentName: new RegExp(escapeRegExp(lastWord), 'i'),
        };

        logger.info(`[검색 전략 1] 구(${gu}) + 마지막단어(${lastWord})`);
        trades = await Trade.find(strategy1Conditions)
          .sort({ dealDate: -1 })
          .lean()
          .exec();

        if (trades.length > 0) {
          searchStrategy = 'gu_lastword';
          logger.info(`[검색 전략 1] 성공: ${trades.length}건`);
        }
      }

      // 전략 2: 구 + 전체 아파트명(공백 제거)으로 검색
      if (trades.length === 0) {
        const fullAptName = apartmentName.replace(/\s+/g, '');
        const strategy2Conditions = {
          ...baseConditions,
          ...guFilter,
          apartmentName: new RegExp(escapeRegExp(fullAptName), 'i'),
        };

        logger.info(`[검색 전략 2] 구(${gu}) + 전체아파트명(${fullAptName})`);
        trades = await Trade.find(strategy2Conditions)
          .sort({ dealDate: -1 })
          .lean()
          .exec();

        if (trades.length > 0) {
          searchStrategy = 'gu_fullname';
          logger.info(`[검색 전략 2] 성공: ${trades.length}건`);
        }
      }

      // 전략 3: 구 전체 검색 (지역 전체 분석)
      if (trades.length === 0) {
        const strategy3Conditions = {
          ...baseConditions,
          ...guFilter,
        };

        logger.info(`[검색 전략 3] 구(${gu}) 전체 검색`);
        trades = await Trade.find(strategy3Conditions)
          .sort({ dealDate: -1 })
          .lean()
          .exec();

        searchStrategy = 'gu_all';
        logger.info(`[검색 전략 3] 성공: ${trades.length}건 (지역 전체 분석)`);
      }
    } else {
      // 기존 로직: 동 검색 또는 일반 검색
      const searchConditions = { ...baseConditions };

      if (dong) {
        searchConditions.dong = new RegExp(escapeRegExp(dong), 'i');
      }

      if (apartmentName) {
        const keywords = generateKeywords(apartmentName);
        logger.info(`[DB 검색] 아파트명 키워드: [${keywords.join(', ')}]`);
        searchConditions.$or = keywords.map((kw) => ({
          apartmentName: new RegExp(escapeRegExp(kw), 'i'),
        }));
      }

      logger.info(`[DB 검색] 기본 검색 조건:`, JSON.stringify(searchConditions, null, 2));

      let rawTrades = await Trade.find(searchConditions)
        .sort({ dealDate: -1 })
        .limit(5000)
        .lean()
        .exec();

      // 단지 번호가 검색어에 포함되어 있으면 후처리로 정확 필터링
      const danjiMatch = apartmentName?.match(/(\d+)단지/);
      if (danjiMatch && rawTrades.length > 0) {
        const danjiNumber = danjiMatch[1];
        const beforeCount = rawTrades.length;
        trades = rawTrades.filter(trade =>
          trade.apartmentName.includes(`${danjiNumber}단지`)
        );
        logger.info(`[단지 필터] ${danjiNumber}단지로 필터링: ${beforeCount}건 → ${trades.length}건`);
      } else {
        trades = rawTrades;
      }

      searchStrategy = dong ? 'dong' : 'default';
    }

    logger.info(`[DB 검색] 결과: ${trades.length}건 (전략: ${searchStrategy})`);

    // 데이터가 부족하면 API에서 가져와서 DB에 저장
    const MIN_REQUIRED_TRADES = 10;
    if (trades.length < MIN_REQUIRED_TRADES) {
      logger.info(`[DB 데이터 부족] ${trades.length}건 < ${MIN_REQUIRED_TRADES}건, API에서 데이터 수집 시작`);

      try {
        // API에서 데이터 가져오기
        const regionQuery = region || query.split(' ')[0] || '';
        const aptQuery = apartmentName || null;

        logger.info(`[API 호출] 지역: ${regionQuery}, 아파트: ${aptQuery}, 기간: ${months}개월`);

        const apiTrades = await getApartmentTrades(regionQuery, aptQuery, months);

        if (!apiTrades.error && Array.isArray(apiTrades) && apiTrades.length > 0) {
          logger.info(`[API 응답] ${apiTrades.length}건 수집됨`);

          // 법정동 코드 조회
          const lawdCd = findRegionCode(regionQuery) || findRegionCode(query);

          // DB에 저장
          const savedCount = await saveTradesToDB(apiTrades, region || regionQuery, lawdCd);

          if (savedCount > 0) {
            logger.info(`[DB 저장 완료] ${savedCount}건 저장됨, DB 재검색 시작`);

            // DB 재검색하여 최신 데이터 가져오기
            if (dong) {
              baseConditions.dong = new RegExp(escapeRegExp(dong), 'i');
            }
            if (apartmentName) {
              const keywords = generateKeywords(apartmentName);
              baseConditions.$or = keywords.map((kw) => ({
                apartmentName: new RegExp(escapeRegExp(kw), 'i'),
              }));
            }

            const refreshedTrades = await Trade.find(baseConditions)
              .sort({ dealDate: -1 })
              .lean()
              .exec();

            logger.info(`[DB 재검색] ${refreshedTrades.length}건 조회됨`);
            trades = refreshedTrades;
          }
        } else if (apiTrades.error) {
          logger.warn(`[API 오류] ${apiTrades.error}`);
        } else {
          logger.warn(`[API 응답] 데이터 없음`);
        }
      } catch (error) {
        logger.error('[API 호출 및 저장 오류]:', error);
        // API 실패해도 기존 DB 결과는 반환
      }
    }

    logger.info(`[최종 결과] ${trades.length}건 (전략: ${searchStrategy})`);

    // 결과가 없을 때 유사 아파트명 제안
    let suggestions = [];
    if (trades.length === 0 && apartmentName && apartmentName.length >= 4) {
      logger.info(`[유사 검색] "${apartmentName}" 대신 유사한 아파트 검색`);

      // 원본 키워드의 일부만 사용해서 재검색
      const partialKeywords = generateKeywords(apartmentName)
        .filter(k => k.length >= 4)
        .slice(0, 5); // 상위 5개만

      const suggestionConditions = {
        ...baseConditions,
        $or: partialKeywords.map(kw => ({
          apartmentName: new RegExp(escapeRegExp(kw), 'i'),
        })),
      };

      const suggestedTrades = await Trade.find(suggestionConditions)
        .limit(10)
        .lean()
        .exec();

      if (suggestedTrades.length > 0) {
        suggestions = [...new Set(suggestedTrades.map(t => t.apartmentName))].slice(0, 5);
        logger.info(`[유사 검색] ${suggestions.length}개 아파트 발견: ${suggestions.join(', ')}`);
      }
    }

    // 결과 변환 (기존 API 형식에 맞춤)
    const formattedTrades = trades.map((trade) => ({
      name: trade.apartmentName,
      date: trade.dealDate.toISOString().split('T')[0],
      price: trade.price,
      area: trade.area,
      floor: trade.floor,
      build_year: trade.buildYear,
      dong: trade.dong,
      jibun: trade.jibun,
    }));

    // 파싱 정보도 함께 반환 (전략 3이면 아파트명 null로 설정)
    const parsedResult = {
      region,
      dong,
      apartmentName: searchStrategy === 'gu_all' ? null : apartmentName,
    };

    return {
      trades: formattedTrades,
      parsed: parsedResult,
      suggestions: suggestions, // 유사 아파트 제안
    };
  } catch (error) {
    logger.error('[DB 검색 오류]:', error);
    return { error: error.message };
  }
};

/**
 * 검색어 파싱
 * @param {string} query - 검색어
 * @returns {Object} - { region, dong, apartmentName }
 */
const parseQuery = (query) => {
  const parts = query.trim().split(/\s+/);

  let region = null;
  let gu = null;
  let dong = null;
  let apartmentName = null;
  let lastWord = null;

  // 첫 번째 단어를 지역으로 간주 (시/군 접미사 제거)
  // 단, 첫 번째 단어가 동/읍/면으로 끝나면 지역이 아님
  if (parts.length > 0) {
    const firstWord = parts[0];
    if (!/(동|읍|면)$/.test(firstWord)) {
      region = firstWord.replace(/(시|군)$/, ''); // "수원시" -> "수원", "광명시" -> "광명"
    }
  }

  // 동/구/읍/면 패턴 추출
  const dongPattern = /([가-힣]+)(구|동|읍|면)$/;
  const dongIndex = parts.findIndex((part) => dongPattern.test(part));

  if (dongIndex >= 0) {
    const match = parts[dongIndex].match(dongPattern);
    if (match) {
      if (match[2] === '구') {
        // "팔달구" -> gu = "팔달"
        gu = match[1];
      } else {
        // "대치동" -> dong = "대치동" (접미사 유지)
        dong = parts[dongIndex];
      }
    }
  }

  // 나머지를 아파트명으로 간주
  const aptStartIndex = dongIndex >= 0 ? dongIndex + 1 : 1;
  if (aptStartIndex < parts.length) {
    const aptParts = parts.slice(aptStartIndex);
    apartmentName = aptParts.join(' ');

    // 마지막 단어 추출 (도로명/지번 제외)
    const addressPattern = /\d+|로\d*$|길\d*$/;
    const filteredParts = aptParts.filter(w => !addressPattern.test(w));
    if (filteredParts.length > 0) {
      lastWord = filteredParts[filteredParts.length - 1];
    }
  } else if (dongIndex < 0 && parts.length > 1) {
    // 동이 없으면 두 번째 단어부터 아파트명
    const aptParts = parts.slice(1);
    apartmentName = aptParts.join(' ');

    const addressPattern = /\d+|로\d*$|길\d*$/;
    const filteredParts = aptParts.filter(w => !addressPattern.test(w));
    if (filteredParts.length > 0) {
      lastWord = filteredParts[filteredParts.length - 1];
    }
  }

  // 아파트명이 실제로는 동/읍/면 이름인 경우 처리
  // 예: "수원 영통구 영통동" → apartmentName이 "영통동"이 되는데, 이는 동 이름임
  if (apartmentName && !dong) {
    const aptDongMatch = apartmentName.trim().match(/^([가-힣]+)(동|읍|면)$/);
    if (aptDongMatch) {
      dong = apartmentName.trim(); // "영통동" 그대로 유지
      apartmentName = null; // 동 이름이므로 아파트명은 없음
      lastWord = null;
    }
  }

  return { region, gu, dong, apartmentName, lastWord };
};

// 하드코딩 fallback (DB 로드 전 또는 seed 미실행 시)
const DEFAULT_BRANDS = [
  '모아미래도', '모아엘가', '모아',
  '푸르지오', '자이', '래미안', '힐스테이트', 'e편한세상', '아이파크',
  '롯데캐슬', '두산위브', '포레나', '센트레빌', '꿈에그린',
  '반도유보라', '대방노블랜드', '우미린', '코오롱하늘채', '동문굿모닝힐',
  '더샵', '호반', '해링턴', '아너스빌',
];

const DEFAULT_SYNONYMS = {
  '자이': ['Xi', 'xi', 'XI'],
  'Xi': ['자이'],
  'e편한세상': ['이편한세상', 'E편한세상'],
  '이편한세상': ['e편한세상', 'E편한세상'],
  '래미안': ['레미안', 'Raemian'],
  '레미안': ['래미안'],
  '푸르지오': ['prugio', 'Prugio'],
  '아이파크': ['I-Park', 'iPark', 'ipark'],
  '힐스테이트': ['Hillstate', 'hillstate'],
  '위브': ["We've", 'weve'],
};

const DEFAULT_PET_NAMES = [
  '센트럴타운', '센트럴', '포레', '퍼스티어', '파크', '시티', '타워', '스위트',
  '프리미엄', '더', '스테이지', '어울림', '아너스', '더원', '스카이',
  '테라스', '더퍼스트', '포레스타', '센텀', '써밋', '데시앙', 'SK뷰',
  '어반', '레이크', '밸리', '힐', '가든', '플라자', '빌', '뷰',
];

// DB에서 가져오거나 기본값 사용
const getBrands = () => AppConfig.get('brands', DEFAULT_BRANDS);
const getSynonyms = () => AppConfig.get('synonyms', DEFAULT_SYNONYMS);
const getPetNames = () => AppConfig.get('petNames', DEFAULT_PET_NAMES);
const getCompoundBrands = () => AppConfig.get('compoundBrands', []);

/**
 * 아파트명에서 여러 검색 키워드 생성 (Phase 1: 브랜드 분리 + 동음이의어 + Pet Name)
 * @param {string} apartmentName - 아파트명
 * @returns {Array<string>} - 키워드 배열
 */
const generateKeywords = (apartmentName) => {
  const BRANDS = getBrands();
  const SYNONYMS = getSynonyms();
  const PET_NAMES = getPetNames();
  const compoundBrands = getCompoundBrands();

  const keywords = [];

  // 1. 원본
  keywords.push(apartmentName);

  // 2. 공백 제거
  const noSpace = apartmentName.replace(/\s+/g, '');
  if (noSpace !== apartmentName) {
    keywords.push(noSpace);
  }

  // 3. 도로명/지번 필터링
  const words = apartmentName.split(/\s+/).filter((w) => w.length > 0);
  const addressPattern = /\d+|로\d*$|길\d*$/;
  const aptWords = words.filter((w) => !addressPattern.test(w));

  if (aptWords.length > 0) {
    const aptNameOnly = aptWords.join(' ');
    if (aptNameOnly !== apartmentName) {
      keywords.push(aptNameOnly);
      keywords.push(aptNameOnly.replace(/\s+/g, ''));
    }
  }

  // 3-1. 입력 단어 자체가 동음이의어인지 확인 (역방향 매핑)
  for (const word of aptWords) {
    if (SYNONYMS[word]) {
      keywords.push(...SYNONYMS[word]);
    }
  }

  // 전체 이름에 대해서도 동음이의어 확인
  if (SYNONYMS[noSpace]) {
    keywords.push(...SYNONYMS[noSpace]);
  }

  // 4. 브랜드명 추출 및 분리
  const foundBrands = [];
  for (const brand of BRANDS) {
    const regex = new RegExp(brand, 'gi');
    if (regex.test(noSpace)) {
      foundBrands.push(brand);
      keywords.push(brand);

      // 브랜드 제외한 나머지 추출 (지역명 등)
      const withoutBrand = noSpace.replace(regex, '').trim();
      if (withoutBrand.length >= 2) {
        keywords.push(withoutBrand);
      }

      // 동음이의어 추가
      if (SYNONYMS[brand]) {
        keywords.push(...SYNONYMS[brand]);
      }
    }
  }

  // 5. Pet Name 제거 버전
  for (const petName of PET_NAMES) {
    const regex = new RegExp(petName, 'gi');
    if (regex.test(noSpace)) {
      const withoutPet = noSpace.replace(regex, '').trim();
      if (withoutPet.length >= 2) {
        keywords.push(withoutPet);
      }
    }
  }

  // 6. 복합 브랜드명 분리 (DB에서 가져온 패턴 사용)
  for (const { pattern: patternStr, parts } of compoundBrands) {
    const regex = new RegExp(patternStr, 'i');
    if (regex.test(noSpace)) {
      keywords.push(...parts);
    }
  }

  // 7. 첫/마지막 단어 추출
  if (words.length > 1) {
    const lastWord = words[words.length - 1];
    if (lastWord.length >= 2 && !addressPattern.test(lastWord)) {
      keywords.push(lastWord);
    }

    const firstWord = words[0];
    if (firstWord.length >= 2 && !addressPattern.test(firstWord)) {
      keywords.push(firstWord);
    }
  }

  // 8. n-gram 생성 (2-gram, 3-gram)
  if (noSpace.length >= 3) {
    // 2-gram: "도곡렉슬" → [도곡, 곡렉, 렉슬]
    const bigrams = generateNgrams(noSpace, 2);
    keywords.push(...bigrams);

    // 3-gram: "도곡렉슬" → [도곡렉, 곡렉슬]
    if (noSpace.length >= 4) {
      const trigrams = generateNgrams(noSpace, 3);
      keywords.push(...trigrams);
    }
  }

  // 9. 초성 추출 (초성 검색용)
  // 아파트명의 초성을 키워드로 추가
  const chosung = getChosung(noSpace);
  if (chosung && chosung.length >= 2) {
    keywords.push(chosung);
  }

  // 10. 단지 번호 처리 ("1단지", "2단지" 등)
  // "수원모아미래도센트럴타운1단지" → "수원모아미래도센트럴타운", "1단지" 제거 버전
  const danjiPattern = /(\d+)단지/g;
  if (danjiPattern.test(noSpace)) {
    const withoutDanji = noSpace.replace(/\d+단지/g, ''); // "1단지" 제거
    if (withoutDanji.length >= 2) {
      keywords.push(withoutDanji);
    }

    // 단지 번호만 추출
    const danjiMatches = noSpace.match(/\d+단지/g);
    if (danjiMatches) {
      keywords.push(...danjiMatches);
    }
  }

  // 11. 긴 이름일 때 연속 부분 문자열 생성 (슬라이딩 윈도우)
  // "수원모아미래도센트럴타운" → "모아미래도", "미래도센트럴", "센트럴타운" 등
  if (noSpace.length >= 8) {
    // 4~6글자 부분 문자열 생성
    for (let len = 4; len <= 6; len++) {
      for (let i = 0; i <= noSpace.length - len; i++) {
        const substring = noSpace.substring(i, i + len);
        // 의미 있는 부분만 추가 (숫자만으로 시작하지 않음)
        if (!/^\d/.test(substring)) {
          keywords.push(substring);
        }
      }
    }
  }

  // 12. 숫자 제거 버전 (전체)
  const withoutNumbers = noSpace.replace(/\d+/g, '');
  if (withoutNumbers !== noSpace && withoutNumbers.length >= 2) {
    keywords.push(withoutNumbers);
  }

  // 중복 제거 및 최소 길이 필터
  const unique = [...new Set(keywords)]
    .filter((k) => k && k.length >= 2)
    .map(k => k.trim())
    .filter(k => k.length >= 2);

  return unique;
};

/**
 * 아파트 통계 조회 (평형별 거래 건수)
 * @param {string} apartmentName - 아파트명
 * @param {string} region - 지역
 * @param {string} dong - 동
 * @returns {Promise<Array>} - 평형별 통계
 */
export const getApartmentAreas = async (apartmentName, region, dong) => {
  try {
    const conditions = {
      apartmentName: new RegExp(escapeRegExp(apartmentName), 'i'),
    };

    if (region) {
      conditions.region = new RegExp(escapeRegExp(region), 'i');
    }

    if (dong) {
      conditions.dong = new RegExp(escapeRegExp(dong), 'i');
    }

    const areas = await Trade.aggregate([
      { $match: conditions },
      {
        $group: {
          _id: { $round: '$area' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return areas.map((item) => ({
      area: item._id,
      pyeong: Math.round(item._id * 0.3025),
      count: item.count,
    }));
  } catch (error) {
    logger.error('[평형 통계 조회 오류]:', error);
    return [];
  }
};

export default {
  searchTrades,
  getApartmentAreas,
};
