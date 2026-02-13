import mongoose from 'mongoose';

const tradeSchema = new mongoose.Schema({
  // 아파트 정보
  apartmentName: {
    type: String,
    required: true,
    index: true,
  },
  region: {
    type: String,
    required: true,
    index: true,
  },
  dong: {
    type: String,
    required: true,
    index: true,
  },
  lawdCd: {
    type: String,
    required: true,
    index: true,
  },
  jibun: {
    type: String,
    default: '',
  },

  // 거래 정보
  area: {
    type: Number,
    required: true,
    index: true,
  },
  price: {
    type: Number,
    required: true,
  },
  floor: {
    type: Number,
    default: 0,
  },
  buildYear: {
    type: Number,
    default: 0,
  },
  dealDate: {
    type: Date,
    required: true,
    index: true,
  },

  // 메타 정보
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// 복합 인덱스
tradeSchema.index({ region: 1, dong: 1 });
tradeSchema.index({ apartmentName: 1, area: 1, dealDate: -1 });
tradeSchema.index({ lawdCd: 1, dealDate: -1 });

// 텍스트 검색 인덱스 (아파트명, 동명 검색용)
tradeSchema.index({ apartmentName: 'text', dong: 'text' });

// 중복 방지 인덱스 (같은 거래는 한 번만 저장)
tradeSchema.index(
  { apartmentName: 1, dong: 1, area: 1, price: 1, floor: 1, dealDate: 1 },
  { unique: true }
);

const Trade = mongoose.model('Trade', tradeSchema);

export default Trade;
