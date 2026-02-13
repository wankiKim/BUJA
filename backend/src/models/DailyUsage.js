import mongoose from 'mongoose';

const dailyUsageSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  date: {
    type: String,
    required: true, // 'YYYY-MM-DD'
  },
  searchCount: {
    type: Number,
    default: 0,
    min: 0,
  },
  searches: [{
    query: String,
    timestamp: Date,
  }],
}, {
  timestamps: true,
});

// 복합 유니크 인덱스
dailyUsageSchema.index({ userId: 1, date: 1 }, { unique: true });

// TTL 인덱스: 30일 후 자동 삭제
dailyUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const DailyUsage = mongoose.model('DailyUsage', dailyUsageSchema);

export default DailyUsage;
