import mongoose from 'mongoose';

const externalDataCacheSchema = new mongoose.Schema({
  // 캐시 키
  cacheKey: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },

  // 데이터 타입
  dataType: {
    type: String,
    required: true,
    enum: ['infra', 'population', 'news', 'location'],
    index: true,
  },

  // 검색 쿼리 (참고용)
  query: {
    type: String,
    default: '',
  },

  // 캐시된 데이터
  data: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },

  // TTL 설정 (데이터 타입별 다름)
  ttl: {
    type: Number,
    default: 3600, // 기본 1시간 (초 단위)
  },

  // 메타 정보
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

// TTL 인덱스 (ttl 값에 따라 자동 삭제)
externalDataCacheSchema.index({ createdAt: 1 }, { expireAfterSeconds: 0 });

// 정적 메소드: 캐시 조회
externalDataCacheSchema.statics.getCache = async function(cacheKey) {
  return await this.findOne({ cacheKey });
};

// 정적 메소드: 캐시 저장/업데이트
externalDataCacheSchema.statics.setCache = async function(cacheKey, dataType, data, query = '', ttl = 3600) {
  return await this.findOneAndUpdate(
    { cacheKey },
    {
      cacheKey,
      dataType,
      data,
      query,
      ttl,
      createdAt: new Date(), // TTL 갱신을 위해 createdAt 업데이트
    },
    { upsert: true, new: true }
  );
};

// TTL별 권장 시간 (초 단위)
externalDataCacheSchema.statics.TTL = {
  INFRA: 7 * 24 * 3600, // 인프라: 7일
  POPULATION: 30 * 24 * 3600, // 인구: 30일
  NEWS: 3600, // 뉴스: 1시간
  LOCATION: 30 * 24 * 3600, // 위치: 30일
};

const ExternalDataCache = mongoose.model('ExternalDataCache', externalDataCacheSchema);

export default ExternalDataCache;
