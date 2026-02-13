import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import logger from '../utils/logger.js';
import { parseStringPromise } from 'xml2js';
import ExternalDataCache from '../models/ExternalDataCache.js';

class RealEstateAIAnalyzer {
  constructor() {
    this.naverId = process.env.NAVER_CLIENT_ID?.trim() || '';
    this.naverSecret = process.env.NAVER_CLIENT_SECRET?.trim() || '';
    this.popApiKey = process.env.POPULATION_API_KEY?.trim() || '';
    this.kakaoKey = process.env.KAKAO_API_KEY?.trim() || '';
    this._openaiClient = null; // Lazy-loaded OpenAI client
    this._geminiClient = null; // Lazy-loaded Gemini client

    if (!this.kakaoKey) {
      logger.warn('!!! 카카오 API 키 미설정 !!!');
    }
  }

  // Lazy-load OpenAI client to avoid ES module timing issues
  getOpenAIClient() {
    if (!this._openaiClient) {
      const openaiKey = process.env.OPENAI_API_KEY?.trim() || '';
      this._openaiClient = openaiKey ? new OpenAI({ apiKey: openaiKey }) : null;
    }
    return this._openaiClient;
  }

  // Lazy-load Gemini client
  getGeminiClient() {
    if (!this._geminiClient) {
      const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
      this._geminiClient = geminiKey ? new GoogleGenerativeAI(geminiKey) : null;
    }
    return this._geminiClient;
  }

  // Backward compatibility
  getClient() {
    return this.getOpenAIClient();
  }

  /**
   * 좌표 및 행정구역 코드 획득
   */
  async getLocationInfo(address) {
    if (!this.kakaoKey) return null;

    const headers = { Authorization: `KakaoAK ${this.kakaoKey}` };
    let cleanAddr = address.split(' ').join(' ');

    if (cleanAddr.includes('천안') && !cleanAddr.includes('충남')) {
      cleanAddr = '충남 ' + cleanAddr;
    }

    const searchPatterns = [
      cleanAddr,
      cleanAddr.split(' ').slice(0, 4).join(' '),
      cleanAddr.split(' ').slice(0, 3).join(' '),
    ];

    for (const pattern of searchPatterns) {
      if (pattern.length < 5) continue;

      try {
        const url = 'https://dapi.kakao.com/v2/local/search/address.json';
        const response = await axios.get(url, {
          params: { query: pattern, size: 1 },
          headers,
          timeout: 3000,
        });

        const docs = response.data.documents || [];
        if (docs.length > 0) {
          const doc = docs[0];
          const addr = doc.address || doc.road_address;
          return {
            x: doc.x,
            y: doc.y,
            h_code: addr?.h_code || '',
            b_code: addr?.b_code || '',
          };
        }
      } catch (error) {
        continue;
      }
    }

    // 주소 검색 실패 → 키워드(장소) 검색 폴백
    try {
      const kwUrl = 'https://dapi.kakao.com/v2/local/search/keyword.json';
      const kwResp = await axios.get(kwUrl, {
        params: { query: address, size: 1 },
        headers,
        timeout: 3000,
      });
      const kwDocs = kwResp.data.documents || [];
      if (kwDocs.length > 0) {
        return {
          x: kwDocs[0].x,
          y: kwDocs[0].y,
          h_code: '',
          b_code: '',
        };
      }
    } catch (error) {
      // 무시
    }

    return null;
  }

  /**
   * 인프라 수집 (좌표 기반)
   */
  async searchNearbyKakao(locInfo) {
    if (!locInfo) {
      return { summary: '주변 정보를 수집할 수 없습니다.', data: {} };
    }

    const { x, y } = locInfo;

    // 캐시 확인 (TTL: 7일)
    const cacheKey = `infra_${x}_${y}`;
    try {
      const cached = await ExternalDataCache.getCache(cacheKey);
      if (cached) {
        logger.info(`[인프라 캐시 HIT] ${cacheKey}`);
        return cached.data;
      }
    } catch (error) {
      logger.warn('[인프라 캐시 조회 오류]:', error);
    }
    const headers = { Authorization: `KakaoAK ${this.kakaoKey}` };
    const url = 'https://dapi.kakao.com/v2/local/search/category.json';
    const results = [];
    const chartData = {};

    const categories = {
      SW8: '지하철역',  // 1단계: 교통 접근성 (가장 중요)
      HP8: '병원',      // 1단계: 의료 시설
      CE7: '카페',      // 1단계: 상권 활성화 지표
      SC4: '학교',      // 기존
      AC5: '학원',      // 기존
      MT1: '마트',      // 기존
      CS2: '편의점',    // 기존
      BK9: '은행',      // 2단계: 금융 접근성
      CT1: '문화시설',  // 2단계: 생활 품질
      PK6: '주차장',    // 2단계: 주거 편의성
      OL7: '주유소',    // 기존
    };

    for (const [code, label] of Object.entries(categories)) {
      try {
        const response = await axios.get(url, {
          params: {
            category_group_code: code,
            x,
            y,
            radius: 2000,
            size: 5,
            sort: 'distance',
          },
          headers,
          timeout: 2000,
        });

        const docs = response.data.documents || [];
        if (docs.length > 0) {
          const items = docs.slice(0, 3).map(d => `${d.place_name}(${d.distance}m)`);
          results.push(`[${label}] ${items.join(', ')}`);
          chartData[label] = parseInt(docs[0].distance, 10);
        } else {
          chartData[label] = 2000;
        }
      } catch (error) {
        chartData[label] = 2000;
      }
    }

    const result = {
      summary: results.length > 0 ? results.join('\n') : '근처 주요 인프라 정보 부족',
      data: chartData,
    };

    // 캐시에 저장 (TTL: 7일)
    try {
      await ExternalDataCache.setCache(
        cacheKey,
        'infra',
        result,
        `${x},${y}`,
        ExternalDataCache.TTL.INFRA
      );
      logger.info(`[인프라 캐시 저장] ${cacheKey}`);
    } catch (error) {
      logger.warn('[인프라 캐시 저장 오류]:', error);
    }

    return result;
  }

  /**
   * 네이버 뉴스 수집
   */
  async getNaverNews(query) {
    if (!this.naverId || !this.naverSecret) {
      return '뉴스 수집 불가';
    }

    // 캐시 확인 (TTL: 1시간)
    const cacheKey = `news_${query.replace(/\s+/g, '_')}`;
    try {
      const cached = await ExternalDataCache.getCache(cacheKey);
      if (cached) {
        logger.info(`[뉴스 캐시 HIT] ${cacheKey}`);
        return cached.data;
      }
    } catch (error) {
      logger.warn('[뉴스 캐시 조회 오류]:', error);
    }

    const headers = {
      'X-Naver-Client-Id': this.naverId,
      'X-Naver-Client-Secret': this.naverSecret,
    };

    const newsList = [];
    const parts = query.split(' ');
    if (parts.length === 0) return '검색어 부족';

    const searchTerm = parts.length > 1
      ? `${parts[0]} ${parts[parts.length - 1]} 부동산 전망`
      : `${parts[0]} 부동산 전망`;

    try {
      const response = await axios.get('https://openapi.naver.com/v1/search/news.json', {
        headers,
        params: {
          query: searchTerm,
          display: 4,
          sort: 'sim',
        },
        timeout: 2000,
      });

      const items = response.data.items || [];
      for (const item of items) {
        const title = item.title
          .replace(/<b>/g, '')
          .replace(/<\/b>/g, '')
          .replace(/&quot;/g, '"');
        newsList.push(`• ${title}`);
      }
    } catch (error) {
      logger.error('뉴스 수집 오류:', error.message);
    }

    const result = newsList.length > 0 ? newsList.join('\n') : '최근 관련 뉴스 없음';

    // 캐시에 저장 (TTL: 1시간)
    try {
      await ExternalDataCache.setCache(
        cacheKey,
        'news',
        result,
        query,
        ExternalDataCache.TTL.NEWS
      );
      logger.info(`[뉴스 캐시 저장] ${cacheKey}`);
    } catch (error) {
      logger.warn('[뉴스 캐시 저장 오류]:', error);
    }

    return result;
  }

  /**
   * 부동산 정책 및 시장 기조 뉴스 수집
   */
  async getPolicyNews(regionName = '전국') {
    if (!this.naverId || !this.naverSecret) {
      return {
        policy: '정책 정보 수집 불가',
        interest_rate: '금리 정보 수집 불가',
        regulations: '규제 정보 수집 불가',
      };
    }

    // 캐시 확인 (TTL: 6시간 - 정책은 자주 바뀌지 않음)
    const cacheKey = `policy_news_${regionName}`;
    try {
      const cached = await ExternalDataCache.getCache(cacheKey);
      if (cached) {
        logger.info(`[정책 뉴스 캐시 HIT] ${cacheKey}`);
        return cached.data;
      }
    } catch (error) {
      logger.warn('[정책 뉴스 캐시 조회 오류]:', error);
    }

    const headers = {
      'X-Naver-Client-Id': this.naverId,
      'X-Naver-Client-Secret': this.naverSecret,
    };

    const result = {
      policy: [],
      interest_rate: [],
      regulations: [],
    };

    try {
      // 1. 부동산 정책 뉴스
      const policyResponse = await axios.get('https://openapi.naver.com/v1/search/news.json', {
        headers,
        params: {
          query: `${regionName !== '전국' ? regionName : ''} 부동산 정책`,
          display: 3,
          sort: 'date',
        },
        timeout: 2000,
      });

      result.policy = (policyResponse.data.items || [])
        .map(item => ({
          title: item.title.replace(/<b>/g, '').replace(/<\/b>/g, '').replace(/&quot;/g, '"'),
          pubDate: item.pubDate,
        }))
        .slice(0, 3);

      // 2. 금리 관련 뉴스
      const rateResponse = await axios.get('https://openapi.naver.com/v1/search/news.json', {
        headers,
        params: {
          query: '기준금리 부동산',
          display: 3,
          sort: 'date',
        },
        timeout: 2000,
      });

      result.interest_rate = (rateResponse.data.items || [])
        .map(item => ({
          title: item.title.replace(/<b>/g, '').replace(/<\/b>/g, '').replace(/&quot;/g, '"'),
          pubDate: item.pubDate,
        }))
        .slice(0, 3);

      // 3. 규제 관련 뉴스 (LTV, DTI 등)
      const regResponse = await axios.get('https://openapi.naver.com/v1/search/news.json', {
        headers,
        params: {
          query: `${regionName !== '전국' ? regionName : ''} 부동산 규제 대출`,
          display: 3,
          sort: 'date',
        },
        timeout: 2000,
      });

      result.regulations = (regResponse.data.items || [])
        .map(item => ({
          title: item.title.replace(/<b>/g, '').replace(/<\/b>/g, '').replace(/&quot;/g, '"'),
          pubDate: item.pubDate,
        }))
        .slice(0, 3);

    } catch (error) {
      logger.error('정책 뉴스 수집 오류:', error.message);
    }

    // 텍스트 포맷으로 변환
    const formatted = {
      policy: result.policy.length > 0
        ? result.policy.map(n => `• ${n.title}`).join('\n')
        : '최근 정책 뉴스 없음',
      interest_rate: result.interest_rate.length > 0
        ? result.interest_rate.map(n => `• ${n.title}`).join('\n')
        : '최근 금리 뉴스 없음',
      regulations: result.regulations.length > 0
        ? result.regulations.map(n => `• ${n.title}`).join('\n')
        : '최근 규제 뉴스 없음',
    };

    // 캐시에 저장 (TTL: 6시간)
    try {
      await ExternalDataCache.setCache(
        cacheKey,
        'news',
        formatted,
        regionName,
        6 * 3600 // 6시간
      );
      logger.info(`[정책 뉴스 캐시 저장] ${cacheKey}`);
    } catch (error) {
      logger.warn('[정책 뉴스 캐시 저장 오류]:', error);
    }

    return formatted;
  }

  /**
   * 인구 분석
   */
  async getPopulationAnalysis(dongName, hCode = null) {
    if (!this.popApiKey) return { summary: '인구 데이터 수집 불가', data: {} };

    const dongClean = dongName ? dongName.replace(/동|읍|면/g, '') : '';

    // 캐시 확인 (TTL: 30일)
    const cacheKey = `population_${dongClean}_${hCode || 'none'}`;
    try {
      const cached = await ExternalDataCache.getCache(cacheKey);
      if (cached) {
        logger.info(`[인구 캐시 HIT] ${cacheKey}`);
        return cached.data;
      }
    } catch (error) {
      logger.warn('[인구 캐시 조회 오류]:', error);
    }
    const now = new Date();
    const monthList = [];

    for (let i = 1; i <= 3; i++) {
      let m = now.getMonth() + 1 - i;
      let y = now.getFullYear();
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      monthList.push(`${y}${String(m).padStart(2, '0')}`);
    }

    const getV = (d, keys) => {
      for (const k of keys) {
        const v = d[k];
        if (v !== undefined) return v;
      }
      return '0';
    };

    const fetchApi = async (url, overrideCode = null, overrideLv = null) => {
      const targetCode = overrideCode || hCode;
      const targetLv = overrideLv || '3';
      const baseUrl = url.replace('http://', 'https://');

      for (const targetYm of monthList) {
        let fullUrl = `${baseUrl}?serviceKey=${this.popApiKey}&type=XML&srchFrYm=${targetYm}&srchToYm=${targetYm}&lv=${targetLv}&regSeCd=1&numOfRows=100`;
        if (targetCode) {
          fullUrl += `&stdgCd=${targetCode}`;
        }

        try {
          const response = await axios.get(fullUrl, { timeout: 10000 });
          const content = response.data;
          const result = await parseStringPromise(content);

          const items = result?.response?.body?.[0]?.items?.[0]?.item || [];
          const parsedItems = items.map(item => {
            const obj = {};
            for (const key in item) {
              obj[key] = item[key][0];
            }
            return obj;
          });

          if (parsedItems.length > 0) {
            return parsedItems;
          }
        } catch (error) {
          continue;
        }
      }

      return [];
    };

    const urlAge = 'https://apis.data.go.kr/1741000/stdgSexdAgePpltn/selectStdgSexdAgePpltn';
    let rows = await fetchApi(urlAge, null, '3');
    if (rows.length === 0) {
      rows = await fetchApi(urlAge, null, '4');
    }

    const matches = rows.filter(r => dongClean && r.stdgNm?.includes(dongClean));

    if (matches.length > 0) {
      try {
        const t = matches.sort((a, b) => (a.stdgNm?.length || 0) - (b.stdgNm?.length || 0))[0];
        const total = parseInt(getV(t, ['totPpltnCnt', 'tot_ppltn_cnt', 'totNmprCnt']), 10) || 1;

        const young = parseInt(getV(t, ['male0AgeNmprCnt', 'feml0AgeNmprCnt']), 10);
        const teens = parseInt(getV(t, ['male10AgeNmprCnt', 'feml10AgeNmprCnt']), 10);
        const mz = parseInt(getV(t, ['male20AgeNmprCnt', 'feml20AgeNmprCnt', 'male30AgeNmprCnt', 'feml30AgeNmprCnt']), 10);
        const mature = parseInt(getV(t, ['male40AgeNmprCnt', 'feml40AgeNmprCnt', 'male50AgeNmprCnt', 'feml50AgeNmprCnt']), 10);
        const senior = parseInt(getV(t, ['male60AgeNmprCnt', 'feml60AgeNmprCnt', 'male70AgeNmprCnt', 'feml70AgeNmprCnt', 'male80AgeNmprCnt', 'feml80AgeNmprCnt', 'male90AgeNmprCnt', 'feml90AgeNmprCnt']), 10);

        const getPct = (val) => (total > 0 ? Math.round((val / total) * 1000) / 10 : 0);

        const result = {
          summary: `[${t.stdgNm}] 영유아 ${getPct(young)}%, 10대 ${getPct(teens)}%, MZ ${getPct(mz)}%`,
          data: {
            young: getPct(young),
            teens: getPct(teens),
            mz: getPct(mz),
            mature: getPct(mature),
            senior: getPct(senior),
          },
        };

        // 캐시에 저장 (TTL: 30일)
        try {
          await ExternalDataCache.setCache(
            cacheKey,
            'population',
            result,
            dongClean,
            ExternalDataCache.TTL.POPULATION
          );
          logger.info(`[인구 캐시 저장] ${cacheKey}`);
        } catch (error) {
          logger.warn('[인구 캐시 저장 오류]:', error);
        }

        return result;
      } catch (error) {
        logger.error('Population parsing error:', error);
      }
    }

    return { summary: '인구 데이터 수집 불가', data: {} };
  }

  /**
   * 통계 계산
   */
  calculateStatistics(trades, skipUnitConversion = false) {
    if (!trades || trades.length === 0) return null;

    try {
      const prices = trades.filter(t => t.price > 0).map(t => t.price);
      if (prices.length === 0) return null;

      const sortedTrades = [...trades].sort((a, b) => new Date(a.date) - new Date(b.date));
      const firstPrice = sortedTrades[0].price;
      const lastPrice = sortedTrades[sortedTrades.length - 1].price;

      const priceChangeRate = firstPrice > 0
        ? Math.round(((lastPrice - firstPrice) / firstPrice) * 10000) / 100
        : 0;

      const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
      const sorted = [...prices].sort((a, b) => a - b);
      const median = sorted.length % 2 === 0
        ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
        : sorted[Math.floor(sorted.length / 2)];

      const recentPrices = sortedTrades.slice(-5).map(t => t.price);
      const recentAvg = recentPrices.reduce((a, b) => a + b, 0) / recentPrices.length;

      // 표준편차
      const variance = prices.reduce((acc, val) => acc + Math.pow(val - avg, 2), 0) / prices.length;
      const stdev = Math.sqrt(variance);
      const volatility = Math.round((stdev / avg) * 10000) / 100;

      // 단위 변환 (평당 가격일 때는 건너뜀)
      const formatPrice = (price) => {
        if (skipUnitConversion) {
          return Math.round(price * 10) / 10; // 소수점 1자리
        }
        return Math.round(price / 1000) / 10; // 억원 단위
      };

      return {
        total_trades: trades.length,
        avg_price: formatPrice(avg),
        median_price: formatPrice(median),
        recent_avg: formatPrice(recentAvg),
        max_price: formatPrice(Math.max(...prices)),
        min_price: formatPrice(Math.min(...prices)),
        volatility,
        price_change_rate: priceChangeRate,
        price_trend: priceChangeRate > 0 ? '상승세' : priceChangeRate < 0 ? '하락세' : '보합',
        volume_trend: trades.length > 10 ? '안정적' : '부족함',
      };
    } catch (error) {
      logger.error('Statistics calculation error:', error);
      return null;
    }
  }

  /**
   * 시세 예측 (최근 3개월 거래가 추세 기반)
   */
  predictCurrentPrice(trades, skipUnitConversion = false) {
    if (!trades || trades.length === 0) return null;

    try {
      // 최근 3개월 거래 데이터 필터링
      const now = new Date();
      const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());

      const recentTrades = trades
        .filter(t => new Date(t.date) >= threeMonthsAgo && t.price > 0)
        .sort((a, b) => new Date(a.date) - new Date(b.date));

      if (recentTrades.length < 2) {
        // 최근 3개월 데이터가 부족하면 전체 데이터 사용
        return this.predictWithAllData(trades, skipUnitConversion);
      }

      // 선형 회귀를 위한 데이터 준비
      const dataPoints = recentTrades.map((trade, index) => ({
        x: index,
        y: trade.price,
      }));

      // 선형 회귀 계산 (y = mx + b)
      const n = dataPoints.length;
      const sumX = dataPoints.reduce((sum, p) => sum + p.x, 0);
      const sumY = dataPoints.reduce((sum, p) => sum + p.y, 0);
      const sumXY = dataPoints.reduce((sum, p) => sum + p.x * p.y, 0);
      const sumXX = dataPoints.reduce((sum, p) => sum + p.x * p.x, 0);

      const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
      const intercept = (sumY - slope * sumX) / n;

      // 현재 시점 예측 (마지막 거래 이후)
      const predictedPrice = slope * n + intercept;

      // 최근 거래가의 표준편차로 예측 범위 계산
      const prices = recentTrades.map(t => t.price);
      const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
      const variance = prices.reduce((acc, val) => acc + Math.pow(val - avgPrice, 2), 0) / prices.length;
      const stdev = Math.sqrt(variance);

      // 예측 범위: 예측값 ± 표준편차
      const minPredicted = Math.max(predictedPrice - stdev, Math.min(...prices));
      const maxPredicted = predictedPrice + stdev;

      // 단위 변환
      const formatPrice = (price) => {
        if (skipUnitConversion) {
          return Math.round(price * 10) / 10; // 소수점 1자리
        }
        return Math.round(price / 1000) / 10; // 억원 단위
      };

      return {
        predicted_price: formatPrice(predictedPrice),
        min_predicted: formatPrice(minPredicted),
        max_predicted: formatPrice(maxPredicted),
        confidence: recentTrades.length >= 5 ? '높음' : '보통',
        recent_trade_count: recentTrades.length,
        trend: slope > 0 ? '상승' : slope < 0 ? '하락' : '보합',
      };
    } catch (error) {
      logger.error('Price prediction error:', error);
      return null;
    }
  }

  /**
   * 전체 데이터로 시세 예측 (최근 3개월 데이터 부족 시)
   */
  predictWithAllData(trades, skipUnitConversion = false) {
    const sortedTrades = [...trades]
      .filter(t => t.price > 0)
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    if (sortedTrades.length < 2) return null;

    // 최근 5개 거래의 평균을 예측값으로 사용
    const recentTrades = sortedTrades.slice(-5);
    const prices = recentTrades.map(t => t.price);
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;

    const variance = prices.reduce((acc, val) => acc + Math.pow(val - avgPrice, 2), 0) / prices.length;
    const stdev = Math.sqrt(variance);

    const formatPrice = (price) => {
      if (skipUnitConversion) {
        return Math.round(price * 10) / 10;
      }
      return Math.round(price / 1000) / 10;
    };

    return {
      predicted_price: formatPrice(avgPrice),
      min_predicted: formatPrice(Math.max(avgPrice - stdev, Math.min(...prices))),
      max_predicted: formatPrice(avgPrice + stdev),
      confidence: '낮음',
      recent_trade_count: recentTrades.length,
      trend: '데이터 부족',
    };
  }

  /**
   * 평당 시세 비교 (지역 내 상대적 평가)
   */
  calculatePricePerPyeongComparison(targetTrades, allRegionTrades) {
    if (!targetTrades || targetTrades.length === 0) return null;
    if (!allRegionTrades || allRegionTrades.length === 0) return null;

    try {
      // 대상 아파트의 평당 평균 가격
      const targetPrices = targetTrades.map(t => t.price / (t.area * 0.3025));
      const targetAvgPerPyeong = targetPrices.reduce((a, b) => a + b, 0) / targetPrices.length;

      // 지역 전체 아파트의 평당 가격 분포
      const regionPricesPerPyeong = allRegionTrades.map(t => t.price / (t.area * 0.3025));
      const sortedRegionPrices = [...regionPricesPerPyeong].sort((a, b) => a - b);

      // 백분위수 계산
      const percentile = sortedRegionPrices.findIndex(p => p >= targetAvgPerPyeong) / sortedRegionPrices.length * 100;

      // 지역 평균 대비 비율
      const regionAvgPerPyeong = regionPricesPerPyeong.reduce((a, b) => a + b, 0) / regionPricesPerPyeong.length;
      const comparisonRate = ((targetAvgPerPyeong - regionAvgPerPyeong) / regionAvgPerPyeong) * 100;

      // 평가 결정
      let evaluation = '적정';
      if (percentile < 30) evaluation = '저평가';
      else if (percentile > 70) evaluation = '고평가';

      return {
        target_price_per_pyeong: Math.round(targetAvgPerPyeong * 10) / 10,
        region_avg_per_pyeong: Math.round(regionAvgPerPyeong * 10) / 10,
        percentile: Math.round(percentile),
        comparison_rate: Math.round(comparisonRate * 10) / 10,
        evaluation,
        region_min: Math.round(Math.min(...regionPricesPerPyeong) * 10) / 10,
        region_max: Math.round(Math.max(...regionPricesPerPyeong) * 10) / 10,
      };
    } catch (error) {
      logger.error('Price per pyeong comparison error:', error);
      return null;
    }
  }

  /**
   * OpenAI로 분석 (GPT-4o-mini)
   */
  async analyzeWithOpenAI(prompt) {
    const client = this.getOpenAIClient();
    if (!client) {
      logger.warn('OpenAI client not available');
      return null;
    }

    try {
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: '부동산 투자 전문가. 한국어로 답변.' },
          { role: 'user', content: prompt },
        ],
      });

      const reportText = response.choices[0].message.content;
      const scoreMatch = reportText.match(/\[투자\s*점수\s*[:：]\s*(\d+)\s*점\]/);
      const score = scoreMatch ? parseInt(scoreMatch[1], 10) : null;

      logger.info(`[OpenAI 분석 완료] 점수: ${score || 'N/A'}점`);

      return {
        report: reportText,
        score,
        provider: 'OpenAI GPT-4o-mini',
      };
    } catch (error) {
      logger.error('OpenAI analysis error:', error);
      return null;
    }
  }

  /**
   * Gemini로 분석 (Gemini 2.5 Flash)
   */
  async analyzeWithGemini(prompt) {
    const geminiClient = this.getGeminiClient();
    if (!geminiClient) {
      logger.warn('Gemini client not available');
      return null;
    }

    try {
      const model = geminiClient.getGenerativeModel({ model: 'gemini-2.5-flash' });
      const result = await model.generateContent(prompt);
      const reportText = result.response.text();

      const scoreMatch = reportText.match(/\[투자\s*점수\s*[:：]\s*(\d+)\s*점\]/);
      const score = scoreMatch ? parseInt(scoreMatch[1], 10) : null;

      logger.info(`[Gemini 분석 완료] 점수: ${score || 'N/A'}점`);

      return {
        report: reportText,
        score,
        provider: 'Google Gemini 2.5 Flash',
      };
    } catch (error) {
      logger.error('Gemini analysis error:', error);
      return null;
    }
  }

  /**
   * AI 리포트 생성 - OpenAI + Gemini 병렬 분석
   */
  async generateAIReport(searchQuery, apartmentInfo, stats, trades, dongName = '', pricePrediction = null, priceComparison = null) {
    const locInfo = await this.getLocationInfo(searchQuery);
    const infraObj = await this.searchNearbyKakao(locInfo);
    const popObj = await this.getPopulationAnalysis(dongName, locInfo?.h_code);
    const newsData = await this.getNaverNews(dongName ? `${dongName} ${apartmentInfo.split(' ')[0]}` : apartmentInfo);

    // 부동산 정책 및 시장 기조 정보 수집
    const regionName = apartmentInfo.split(' ')[0] || '전국';
    const policyData = await this.getPolicyNews(regionName);

    // 시세 예측 정보 포함
    let predictionText = '';
    if (pricePrediction) {
      const unit = stats.unit || '억원';
      predictionText = `
예상 현재 시세: ${pricePrediction.predicted_price}${unit} (${pricePrediction.min_predicted}~${pricePrediction.max_predicted}${unit})
시세 추세: ${pricePrediction.trend}
예측 신뢰도: ${pricePrediction.confidence} (최근 ${pricePrediction.recent_trade_count}건 기반)`;
    }

    // 평당 시세 비교 정보 포함
    let comparisonText = '';
    if (priceComparison) {
      comparisonText = `
평당 시세: ${priceComparison.target_price_per_pyeong}만원/평
지역 평균 대비: ${priceComparison.comparison_rate > 0 ? '+' : ''}${priceComparison.comparison_rate}%
상대 평가: ${priceComparison.evaluation} (상위 ${100 - priceComparison.percentile}%)
지역 평당 범위: ${priceComparison.region_min}~${priceComparison.region_max}만원/평`;
    }

    const prompt = `
부동산 입지 마스터로서 아래 데이터를 기반으로 인사이트를 도출하세요.

분석 대상: ${apartmentInfo}
현장 인프라: ${infraObj.summary}
인구 통계: ${popObj.summary}
최근 실거래가: ${stats.recent_avg}${stats.unit || '억원'}
평균 실거래가: ${stats.avg_price}${stats.unit || '억원'}
가격 추이: ${stats.price_trend} (${stats.price_change_rate}%)
거래 활동성: ${stats.total_trades}건 (${stats.volume_trend})
변동성: ${stats.volatility}%${predictionText}${comparisonText}
관련 뉴스: ${newsData}

정부 정책 및 시장 기조:
[최근 부동산 정책]
${policyData.policy}

[금리 동향]
${policyData.interest_rate}

[규제 및 대출 정책]
${policyData.regulations}

위 정보를 종합하여 투자 가치를 평가하고 100점 만점 점수를 매겨주세요.
${priceComparison ? `특히 지역 내 평당 시세 비교 결과(${priceComparison.evaluation})를 투자 판단에 반영해주세요.` : ''}
**정부 정책과 금리 동향이 이 지역 부동산 시장에 미치는 영향을 반드시 분석에 포함해주세요.**

응답 형식:
[투자 점수: XX점]
(분석 내용 - 정책 영향 포함)
`;

    // OpenAI와 Gemini를 병렬로 호출
    logger.info('[AI 분석 시작] OpenAI + Gemini 병렬 분석');
    const [openaiResult, geminiResult] = await Promise.all([
      this.analyzeWithOpenAI(prompt),
      this.analyzeWithGemini(prompt),
    ]);

    // 결과 검증
    const validResults = [openaiResult, geminiResult].filter(r => r !== null && r.score !== null);

    if (validResults.length === 0) {
      logger.error('[AI 분석 실패] 모든 AI 제공자가 실패했습니다');
      return {
        report: 'AI 분석 불가 (API 키 확인)',
        score: 0,
        infra: infraObj.data,
        pop: popObj.data,
        policy: policyData,
        location: locInfo,
      };
    }

    // 점수 평균 계산
    const scores = validResults.map(r => r.score);
    const averageScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

    logger.info(`[AI 분석 완료] 평균 점수: ${averageScore}점 (${validResults.length}개 모델)`);

    // 의견 통합
    let combinedReport = `## 종합 투자 분석 (${validResults.length}개 AI 모델 종합)\n\n`;
    combinedReport += `**종합 투자 점수: ${averageScore}점** (100점 만점)\n\n`;

    if (validResults.length > 1) {
      combinedReport += `### 개별 분석 결과\n\n`;
      validResults.forEach((result, index) => {
        combinedReport += `#### ${index + 1}. ${result.provider} - ${result.score}점\n`;
        // 점수 라인 제거하고 본문만 추출
        const content = result.report.replace(/\[투자\s*점수\s*[:：]\s*\d+\s*점\]\s*/g, '').trim();
        combinedReport += `${content}\n\n`;
      });

      combinedReport += `---\n\n### 종합 의견\n`;
      combinedReport += `${validResults.length}개 AI 모델의 분석 결과를 종합한 투자 점수는 **${averageScore}점**입니다. `;

      if (averageScore >= 80) {
        combinedReport += `매우 우수한 투자 가치를 보이는 지역입니다.`;
      } else if (averageScore >= 70) {
        combinedReport += `양호한 투자 가치를 보이는 지역입니다.`;
      } else if (averageScore >= 60) {
        combinedReport += `보통 수준의 투자 가치를 보입니다.`;
      } else if (averageScore >= 50) {
        combinedReport += `신중한 검토가 필요한 지역입니다.`;
      } else {
        combinedReport += `투자에 주의가 필요한 지역입니다.`;
      }
    } else {
      // 한 개의 모델만 사용 가능한 경우
      const singleResult = validResults[0];
      combinedReport += `(${singleResult.provider} 분석)\n\n`;
      combinedReport += singleResult.report;
    }

    return {
      report: combinedReport,
      score: averageScore,
      infra: infraObj.data,
      pop: popObj.data,
      policy: policyData,
      ai_details: validResults.map(r => ({
        provider: r.provider,
        score: r.score,
      })),
      location: locInfo,
    };
  }
}

export default RealEstateAIAnalyzer;
