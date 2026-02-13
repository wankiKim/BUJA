import mongoose from 'mongoose';

const apartmentSchema = new mongoose.Schema({
  // 기본 정보
  name: {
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
  jibun: {
    type: String,
    default: '',
  },
  lawdCd: {
    type: String,
    required: true,
    index: true,
  },

  // 위치 정보 (카카오 좌표)
  location: {
    x: String, // 경도
    y: String, // 위도
    h_code: String, // 행정구역 코드
    b_code: String, // 법정구역 코드
  },

  // 건물 정보
  buildYear: Number, // 건축년도
  totalHouseholds: Number, // 총 세대수
  parkingSpaces: Number, // 주차대수
  floorAreaRatio: Number, // 용적률
  buildingCoverageRatio: Number, // 건폐율
  elevators: Number, // 승강기 수
  highestFloor: Number, // 최고층

  // 평형 정보
  availableAreas: [{
    area: Number, // 전용면적 (㎡)
    pyeong: Number, // 평수
    count: Number, // 거래 건수
  }],

  // 캐시된 인프라 정보
  infraCache: {
    data: mongoose.Schema.Types.Mixed,
    cachedAt: Date,
  },

  // 캐시된 인구 통계
  populationCache: {
    data: mongoose.Schema.Types.Mixed,
    cachedAt: Date,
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
apartmentSchema.index({ region: 1, dong: 1 });
apartmentSchema.index({ name: 1, dong: 1 }, { unique: true });

// 텍스트 검색 인덱스
apartmentSchema.index({ name: 'text', dong: 'text', region: 'text' });

const Apartment = mongoose.model('Apartment', apartmentSchema);

export default Apartment;
