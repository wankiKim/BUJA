import mongoose from 'mongoose';

const searchLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  query: {
    type: String,
    required: true,
    trim: true,
  },
  // 파싱된 검색 정보
  apartmentName: {
    type: String,
    trim: true,
  },
  region: {
    type: String,
    trim: true,
  },
  dong: {
    type: String,
    trim: true,
  },
  // 검색 결과 요약
  resultCount: {
    type: Number,
    default: 0,
  },
  hasResult: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
});

// 인기검색어 집계용 인덱스
searchLogSchema.index({ query: 1, createdAt: -1 });
searchLogSchema.index({ createdAt: -1 });
searchLogSchema.index({ userId: 1, createdAt: -1 });

// TTL: 90일 후 자동 삭제
searchLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

const SearchLog = mongoose.model('SearchLog', searchLogSchema);

export default SearchLog;
