import mongoose from 'mongoose';

const watchlistSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  apartmentName: {
    type: String,
    required: [true, '아파트명을 입력해주세요'],
    trim: true,
  },
  region: {
    type: String,
    required: [true, '지역을 입력해주세요'],
    trim: true,
  },
  dong: {
    type: String,
    trim: true,
  },
  area: {
    type: Number,
  },
  pyeong: {
    type: Number,
  },
  buildYear: {
    type: Number,
  },
  latestPrice: {
    type: Number, // 만원 단위
  },
  latestDealDate: {
    type: String, // 'YYYY-MM-DD'
  },
  thresholdPrice: {
    type: Number,
    default: 0,
  },
  alertEnabled: {
    type: Boolean,
    default: true,
  },
  memo: {
    type: String,
    trim: true,
    maxlength: 200,
  },
  lastAlertAt: {
    type: Date,
  },
}, {
  timestamps: true,
});

// 복합 인덱스: 같은 사용자가 같은 아파트를 중복 등록하지 못하도록
watchlistSchema.index({ userId: 1, apartmentName: 1, region: 1, area: 1 }, { unique: true });

const Watchlist = mongoose.model('Watchlist', watchlistSchema);

export default Watchlist;
