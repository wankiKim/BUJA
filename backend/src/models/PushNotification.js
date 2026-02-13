import mongoose from 'mongoose';

const pushNotificationSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, '푸시 제목을 입력해주세요'],
    trim: true,
  },
  body: {
    type: String,
    required: [true, '푸시 내용을 입력해주세요'],
  },
  type: {
    type: String,
    enum: ['all', 'specific', 'watchlist'],
    default: 'all',
  },
  targetUsers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  data: {
    type: mongoose.Schema.Types.Mixed,
  },
  sentCount: {
    type: Number,
    default: 0,
  },
  failedCount: {
    type: Number,
    default: 0,
  },
  sentBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  sentAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

// 인덱스 최적화
pushNotificationSchema.index({ sentAt: -1 });
pushNotificationSchema.index({ sentBy: 1, sentAt: -1 });

const PushNotification = mongoose.model('PushNotification', pushNotificationSchema);

export default PushNotification;
