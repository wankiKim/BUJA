import RealEstateAIAnalyzer from '../services/aiAnalyzer.js';
import { searchTrades } from '../services/tradeSearch.js';
import logger from '../utils/logger.js';
import AnalysisCache from '../models/AnalysisCache.js';
import { logSearch } from './searchController.js';

let analyzer = null;

// Lazy initialization to ensure env vars are loaded
function getAnalyzer() {
  if (!analyzer) {
    analyzer = new RealEstateAIAnalyzer();
  }
  return analyzer;
}

/**
 * 아파트 분석
 */
export const analyzeApartment = async (req, res) => {
  try {
    const { query, selected_area } = req.body;

    if (!query) {
      return res.status(400).json({
        success: false,
        message: '검색어를 입력해주세요.',
      });
    }

    logger.info(`[분석 요청] 검색어: ${query}, 선택 평형: ${selected_area}`);

    // 캐시 확인 (24시간 TTL)
    try {
      const cachedResult = await AnalysisCache.findCache(query, selected_area || null);
      if (cachedResult) {
        logger.info(`[캐시 HIT] 검색어: ${query}, 평형: ${selected_area}, 조회수: ${cachedResult.hitCount}`);
        // 캐시 히트도 검색 기록 저장
        logSearch({
          userId: req.user?._id,
          query,
          apartmentName: cachedResult.result?.apartment_name,
          region: cachedResult.result?.region,
          resultCount: cachedResult.result?.total_count || 0,
          hasResult: true,
        });
        return res.json({
          success: true,
          data: cachedResult.result,
          cached: true,
          cache_hit_count: cachedResult.hitCount,
        });
      }
      logger.info(`[캐시 MISS] 검색어: ${query}, 평형: ${selected_area}`);
    } catch (cacheError) {
      logger.warn('[캐시 조회 오류]:', cacheError);
      // 캐시 오류는 무시하고 정상 분석 진행
    }

    // 동/읍/면만 입력한 경우 에러 처리
    const trimmedQuery = query.trim();
    if (/^[가-힣]+(동|읍|면)$/.test(trimmedQuery) && !trimmedQuery.includes(' ')) {
      return res.status(400).json({
        success: false,
        message: `'${trimmedQuery}'만으로는 검색할 수 없습니다. 시/구 이름을 함께 입력해주세요. (예: "서울 ${trimmedQuery}", "강남구 ${trimmedQuery}")`,
      });
    }

    // Step 1: DB에서 거래 데이터 검색 (최근 18개월)
    const searchResult = await searchTrades(query, 18);

    if (searchResult.error) {
      return res.status(404).json({
        success: false,
        message: searchResult.error,
      });
    }

    const trades = searchResult.trades;
    const { region, dong, apartmentName: parsedAptName } = searchResult.parsed;

    if (!trades || trades.length === 0) {
      return res.status(404).json({
        success: false,
        message: `'${query}'에 대한 실거래 데이터가 없습니다.`,
      });
    }

    // 검색된 아파트 목록 추출 (선택 UI용)
    const apartmentList = {};
    trades.forEach(trade => {
      const aptName = trade.name;
      if (!apartmentList[aptName]) {
        apartmentList[aptName] = {
          name: aptName,
          count: 0,
          dong: trade.dong,
          recent_price: trade.price,
          recent_area: trade.area,
        };
      }
      apartmentList[aptName].count++;
      // 가장 최근 거래 정보로 업데이트
      if (new Date(trade.date) > new Date(apartmentList[aptName].recent_date || 0)) {
        apartmentList[aptName].recent_price = trade.price;
        apartmentList[aptName].recent_area = trade.area;
        apartmentList[aptName].recent_date = trade.date;
      }
    });

    const availableApartments = Object.values(apartmentList)
      .sort((a, b) => b.count - a.count) // 거래량 순 정렬
      .map(apt => ({
        name: apt.name,
        dong: apt.dong,
        count: apt.count,
        recent_price: Math.round(apt.recent_price / 1000) / 10, // 억원
        recent_area: Math.round(apt.recent_area), // 전용면적
        pyeong: Math.round(apt.recent_area * 0.3025), // 평수
      }));

    // 여러 아파트가 검색되었는데 특정 아파트를 지정하지 않은 경우
    // 사용자에게 선택 옵션 제공
    if (availableApartments.length > 1 && !parsedAptName && !query.includes('지역')) {
      logger.info(`[아파트 선택 필요] ${availableApartments.length}개 아파트 발견`);

      // 선택 필요도 검색 기록 저장
      logSearch({
        userId: req.user?._id,
        query,
        region,
        dong,
        resultCount: trades.length,
        hasResult: true,
      });

      return res.json({
        success: true,
        selection_required: true,
        message: `'${query}'에서 ${availableApartments.length}개 아파트를 찾았습니다. 분석할 아파트를 선택해주세요.`,
        available_apartments: availableApartments,
        query: query,
        total_trades: trades.length,
      });
    }

    // 분석 모드 결정: 아파트 지정 vs 지역 전체
    const isRegionWideAnalysis = !parsedAptName;

    let apartmentName;
    let targetTrades;
    let targetArea = null;
    let availableAreas = [];
    let areaGroups = {}; // 평형 그룹화 데이터

    if (isRegionWideAnalysis) {
      // 지역 전체 분석: 모든 거래를 평당 가격으로 변환
      logger.info(`[지역 전체 분석] ${region} ${dong || ''}`);

      apartmentName = `${region || ''} ${dong || ''}`.trim();

      // 평당 가격으로 변환 (가격만 평당으로 정규화, 원 데이터는 유지)
      targetTrades = trades.map(trade => ({
        ...trade,
        pricePerPyeong: Math.round((trade.price / (trade.area * 0.3025)) * 10) / 10, // 만원/평, 소수점 1자리
        originalPrice: trade.price,
        originalArea: trade.area,
      }));

    } else {
      // 아파트 지정 분석: 검색어 유사도 기반 선택
      const mainAptName = trades
        .map(t => t.name)
        .reduce((acc, name) => {
          acc[name] = (acc[name] || 0) + 1;
          return acc;
        }, {});

      // 검색어와 아파트명의 유사도 점수 계산
      const scoreMatch = (aptName) => {
        const aptClean = aptName.replace(/\s+/g, '').toLowerCase();
        const queryParts = query.trim().split(/\s+/);
        // 첫 번째 단어(지역)를 제외한 아파트 검색어
        const aptQueryParts = queryParts.length > 1 ? queryParts.slice(1) : queryParts;
        const aptQuery = aptQueryParts.join('').toLowerCase();

        // 아파트명이 검색어 전체를 포함
        if (aptQuery.length >= 3 && aptClean.includes(aptQuery)) return 800 + aptQuery.length;
        // 검색어가 아파트명 전체를 포함
        if (aptQuery.length >= 3 && aptQuery.includes(aptClean)) return 700;

        // 개별 단어 매칭 점수
        let matchedChars = 0;
        for (const part of aptQueryParts) {
          if (part.length >= 2 && aptClean.includes(part.toLowerCase())) {
            matchedChars += part.length;
          }
        }
        return matchedChars;
      };

      apartmentName = Object.keys(mainAptName).reduce((a, b) => {
        // 유사도 점수 * 1000 + 거래 건수 (유사도 우선, 동점시 거래량)
        const scoreA = scoreMatch(a) * 1000 + mainAptName[a];
        const scoreB = scoreMatch(b) * 1000 + mainAptName[b];
        return scoreA >= scoreB ? a : b;
      });

      logger.info(`[아파트 선택] "${apartmentName}" (유사도: ${scoreMatch(apartmentName)}, 거래: ${mainAptName[apartmentName]}건)`);

      // 해당 아파트 거래만 필터링 후 평형 그룹화
      const aptTrades = trades.filter(t => t.name === apartmentName);
      areaGroups = {};
      for (const trade of aptTrades) {
        const areaKey = Math.round(trade.area);
        if (!areaGroups[areaKey]) {
          areaGroups[areaKey] = [];
        }
        areaGroups[areaKey].push(trade);
      }

      // 평형 리스트 생성
      availableAreas = Object.entries(areaGroups).map(([area, items]) => ({
        area: parseInt(area),
        pyeong: Math.round(parseFloat(area) * 0.3025),
        count: items.length,
      })).sort((a, b) => a.area - b.area);

      // 선택된 평형 결정
      if (selected_area && areaGroups[selected_area]) {
        targetArea = parseInt(selected_area);
      } else {
        // 보편적 평형 우선 (84, 85, 59)
        const commonAreas = [84, 85, 59];
        targetArea = commonAreas.find(a => areaGroups[a] && areaGroups[a].length >= 2);

        if (!targetArea) {
          // 최다 거래 평형 선택
          targetArea = parseInt(
            Object.keys(areaGroups).reduce((a, b) =>
              areaGroups[a].length > areaGroups[b].length ? a : b
            )
          );
        }
      }

      targetTrades = areaGroups[targetArea];
    }

    // Step 2: 통계 분석
    let stats;
    let analysisType = 'apartment'; // 'apartment' or 'region'

    if (isRegionWideAnalysis) {
      analysisType = 'region';

      // 평당 가격으로 통계 계산
      const pricePerPyeongTrades = targetTrades.map(t => ({
        ...t,
        price: t.pricePerPyeong, // 평당 가격을 price로 사용
      }));

      // skipUnitConversion = true로 전달 (평당 가격은 만원 단위 그대로 사용)
      stats = getAnalyzer().calculateStatistics(pricePerPyeongTrades, true);

      // 통계 단위를 평당 가격으로 변경
      if (stats) {
        stats.unit = '만원/평';
        stats.total_apartments = new Set(targetTrades.map(t => t.name)).size;
      }
    } else {
      analysisType = 'apartment';

      // skipUnitConversion = false (기본값, 억원으로 변환)
      stats = getAnalyzer().calculateStatistics(targetTrades, false);
      if (stats) {
        stats.unit = '억원';
      }
    }

    if (!stats) {
      return res.status(500).json({
        success: false,
        message: '통계 분석 중 오류가 발생했습니다.',
      });
    }

    // Step 3: 시세 예측 (최근 3개월 거래가 추세 기반)
    const pricePrediction = getAnalyzer().predictCurrentPrice(
      targetTrades,
      isRegionWideAnalysis // 지역 분석일 때는 평당 가격
    );

    // Step 4: 평당 시세 비교 (아파트 분석일 때만)
    let priceComparison = null;
    if (analysisType === 'apartment' && !isRegionWideAnalysis) {
      priceComparison = getAnalyzer().calculatePricePerPyeongComparison(
        targetTrades,
        trades // 지역 전체 거래 데이터
      );
    }

    // Step 5: AI 리포트 생성 (시세 예측 및 비교 정보 포함)
    const regionName = targetTrades[0]?.region || query.split(' ')[0] || '';
    const mainDong = targetTrades[0]?.dong || '';
    const mainJibun = targetTrades[0]?.jibun || '';

    const searchQuery = `${regionName} ${mainDong} ${mainJibun} ${apartmentName}`;
    const aiAptInfo = isRegionWideAnalysis
      ? `${regionName} ${mainDong} 지역 전체`
      : `${regionName} ${mainDong} ${apartmentName} (전용 ${targetArea}㎡)`;

    const aiResult = await getAnalyzer().generateAIReport(
      searchQuery,
      aiAptInfo,
      stats,
      targetTrades,
      mainDong,
      pricePrediction,
      priceComparison
    );

    // 최근 거래 리스트
    const recentTrades = targetTrades
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 30);

    // 평형별 비교 데이터 (아파트 분석일 때만)
    let areaComparison = [];
    if (analysisType === 'apartment' && !isRegionWideAnalysis) {
      areaComparison = Object.entries(areaGroups || {}).map(([area, items]) => {
        const prices = items.map(t => t.price);
        const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;

        // 해당 평형의 최근 30개 거래
        const areaRecentTrades = items
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 30)
          .map(t => ({
            date: t.date,
            price: t.price,
            floor: t.floor,
          }));

        return {
          area: parseInt(area),
          pyeong: Math.round(parseFloat(area) * 0.3025),
          count: items.length,
          avg_price: Math.round(avgPrice / 1000) / 10, // 억원
          recent_trades: areaRecentTrades,
        };
      }).sort((a, b) => a.area - b.area);
    }

    const result = {
      apartment_name: apartmentName,
      region: regionName,
      analysisType: analysisType,
      main_area: targetArea,
      available_areas: isRegionWideAnalysis ? [] : availableAreas,
      area_comparison: areaComparison, // 평형별 비교 데이터
      statistics: stats,
      price_prediction: pricePrediction, // 시세 예측
      price_comparison: priceComparison, // 평당 시세 비교
      ai_report: aiResult.report,
      investment_score: aiResult.score,
      ai_details: aiResult.ai_details || [], // 듀얼 AI 개별 점수
      infra_chart: aiResult.infra || {},
      pop_chart: aiResult.pop || {},
      policy_news: aiResult.policy || {}, // 정책 및 시장 기조
      recent_trades: recentTrades,
      total_count: targetTrades.length,
      data_warning: targetTrades.length < 5,
      latitude: aiResult.location?.y ? parseFloat(aiResult.location.y) : null,
      longitude: aiResult.location?.x ? parseFloat(aiResult.location.x) : null,
    };

    logger.info(`[분석 완료] ${apartmentName}, 평형: ${targetArea}㎡, 거래수: ${targetTrades.length}`);

    // 검색 기록 저장 (비동기, 실패해도 무시)
    logSearch({
      userId: req.user?._id,
      query,
      apartmentName,
      region: regionName,
      dong: mainDong,
      resultCount: targetTrades.length,
      hasResult: true,
    });

    // 결과를 캐시에 저장
    try {
      await AnalysisCache.setCache(query, selected_area || null, result, analysisType);
      logger.info(`[캐시 저장] 검색어: ${query}, 평형: ${selected_area}`);
    } catch (cacheError) {
      logger.warn('[캐시 저장 오류]:', cacheError);
      // 캐시 저장 실패는 무시
    }

    res.json({
      success: true,
      data: result,
    });

  } catch (error) {
    logger.error('Analyze apartment error:', error);
    res.status(500).json({
      success: false,
      message: '분석 중 오류가 발생했습니다.',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 지역 목록 조회
 */
export const getRegions = async (req, res) => {
  try {
    const RegionCode = (await import('../models/RegionCode.js')).default;
    const allRegions = RegionCode.getAllRegions();

    // 광역시/도 > 구/군 구조로 그룹핑
    const grouped = {};
    for (const r of allRegions) {
      const cityKey = r.parentCity || r.cityShort;
      if (!grouped[cityKey]) grouped[cityKey] = [];
      grouped[cityKey].push({
        code: r.code,
        name: r.district,
        short: r.districtShort,
      });
    }

    res.json({
      success: true,
      data: grouped,
    });
  } catch (error) {
    logger.error('Get regions error:', error);
    res.status(500).json({
      success: false,
      message: '지역 목록 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};
