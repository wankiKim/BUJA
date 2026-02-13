import dotenv from 'dotenv';
dotenv.config();

import RealEstateAIAnalyzer from './src/services/aiAnalyzer.js';

console.log('=== 듀얼 AI 분석 테스트 ===\n');

// API 키 확인
const hasOpenAI = !!process.env.OPENAI_API_KEY?.trim();
const hasGemini = !!process.env.GEMINI_API_KEY?.trim();

console.log(`OpenAI API Key: ${hasOpenAI ? '✓ 설정됨' : '✗ 미설정'}`);
console.log(`Gemini API Key: ${hasGemini ? '✓ 설정됨' : '✗ 미설정'}\n`);

if (!hasOpenAI && !hasGemini) {
  console.log('⚠️  최소 하나의 AI API 키가 필요합니다');
  process.exit(1);
}

// 테스트 데이터
const analyzer = new RealEstateAIAnalyzer();

const testStats = {
  total_trades: 45,
  avg_price: 5.2,
  median_price: 5.1,
  recent_avg: 5.3,
  max_price: 6.0,
  min_price: 4.5,
  volatility: 8.5,
  price_change_rate: 3.2,
  price_trend: '상승세',
  volume_trend: '안정적',
  unit: '억원',
};

const testPrediction = {
  predicted_price: 5.4,
  min_predicted: 5.2,
  max_predicted: 5.6,
  confidence: '높음',
  recent_trade_count: 12,
  trend: '상승',
};

const testComparison = {
  target_price_per_pyeong: 1580,
  region_avg_per_pyeong: 1520,
  percentile: 65,
  comparison_rate: 3.9,
  evaluation: '적정',
  region_min: 1200,
  region_max: 2100,
};

console.log('분석 시작...\n');

try {
  const result = await analyzer.generateAIReport(
    '수원 영통 매탄동',
    '수원 매탄동 광교푸르지오',
    testStats,
    [], // trades (빈 배열)
    '매탄동',
    testPrediction,
    testComparison
  );

  console.log('=== 분석 결과 ===\n');
  console.log(`종합 점수: ${result.score}점\n`);

  if (result.ai_details) {
    console.log('개별 AI 점수:');
    result.ai_details.forEach(detail => {
      console.log(`  - ${detail.provider}: ${detail.score}점`);
    });
    console.log();
  }

  console.log('종합 리포트:');
  console.log(result.report);

  console.log('\n✅ 테스트 완료');
} catch (error) {
  console.error('❌ 테스트 실패:', error.message);
  console.error(error);
  process.exit(1);
}

process.exit(0);
