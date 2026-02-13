import mongoose from 'mongoose';

const analysisCacheSchema = new mongoose.Schema({
  // 쿼리 정보
  query: {
    type: String,
    required: true,
    index: true,
  },
  selectedArea: {
    type: Number,
    default: null,
  },

  // 분석 타입
  analysisType: {
    type: String,
    enum: ['apartment', 'region'],
    default: 'apartment',
  },

  // 캐시된 결과
  result: {
    apartment_name: String,
    region: String,
    analysisType: String,
    main_area: Number,
    available_areas: Array,
    area_comparison: Array,
    statistics: Object,
    price_prediction: Object,
    price_comparison: Object,
    ai_report: String,
    investment_score: Number,
    infra_chart: Object,
    pop_chart: Object,
    recent_trades: Array,
    total_count: Number,
    data_warning: Boolean,
  },

  // 메타 정보
  hitCount: {
    type: Number,
    default: 1,
  },
  lastAccessedAt: {
    type: Date,
    default: Date.now,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

// 복합 인덱스 (쿼리 + 선택 평형)
analysisCacheSchema.index({ query: 1, selectedArea: 1 }, { unique: true });

// TTL 인덱스 (24시간 후 자동 삭제)
analysisCacheSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 }); // 24 hours

// 정적 메소드: 캐시 조회
analysisCacheSchema.statics.findCache = async function(query, selectedArea) {
  const cache = await this.findOne({ query, selectedArea });

  if (cache) {
    // 조회 수 증가 및 마지막 접근 시간 업데이트
    cache.hitCount += 1;
    cache.lastAccessedAt = new Date();
    await cache.save();
  }

  return cache;
};

// 정적 메소드: 캐시 저장/업데이트
analysisCacheSchema.statics.setCache = async function(query, selectedArea, result, analysisType) {
  return await this.findOneAndUpdate(
    { query, selectedArea },
    {
      query,
      selectedArea,
      analysisType,
      result,
      lastAccessedAt: new Date(),
      $inc: { hitCount: 1 },
    },
    { upsert: true, new: true }
  );
};

const AnalysisCache = mongoose.model('AnalysisCache', analysisCacheSchema);

export default AnalysisCache;
