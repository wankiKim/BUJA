import mongoose from 'mongoose';

const consentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, '동의서 제목을 입력해주세요'],
    trim: true,
  },
  content: {
    type: String,
    required: [true, '동의서 내용을 입력해주세요'],
  },
  version: {
    type: String,
    required: true,
    default: '1.0',
  },
  type: {
    type: String,
    enum: ['terms', 'privacy', 'marketing', 'push'],
    required: true,
  },
  required: {
    type: Boolean,
    default: false,
  },
  active: {
    type: Boolean,
    default: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  order: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: true,
});

// 활성화된 동의서만 조회하는 스태틱 메서드
consentSchema.statics.findActive = function() {
  return this.find({ active: true }).sort({ order: 1 });
};

const Consent = mongoose.model('Consent', consentSchema);

export default Consent;
