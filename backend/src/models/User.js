import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, '이메일을 입력해주세요'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, '올바른 이메일 형식이 아닙니다'],
  },
  password: {
    type: String,
    required: [true, '비밀번호를 입력해주세요'],
    minlength: [6, '비밀번호는 최소 6자 이상이어야 합니다'],
    select: false, // 기본 조회 시 제외
  },
  name: {
    type: String,
    required: [true, '이름을 입력해주세요'],
    trim: true,
  },
  phone: {
    type: String,
    trim: true,
  },
  role: {
    type: String,
    enum: ['user', 'admin', 'superadmin'],
    default: 'user',
  },
  membership: {
    tier: {
      type: String,
      enum: ['free', 'gold', 'vip'],
      default: 'free',
    },
    expiresAt: Date,
    subscribedAt: Date,
    autoRenew: {
      type: Boolean,
      default: false,
    },
    platform: {
      type: String,
      enum: ['apple', 'google', 'admin'],
    },
    originalTransactionId: String,
  },
  consents: [{
    consentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Consent',
    },
    agreed: {
      type: Boolean,
      default: false,
    },
    agreedAt: {
      type: Date,
    },
  }],
  pushToken: {
    type: String,
  },
  pushEnabled: {
    type: Boolean,
    default: true,
  },
  refreshToken: {
    type: String,
    select: false,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  lastLoginAt: {
    type: Date,
  },
  passwordResetToken: {
    type: String,
    select: false,
  },
  passwordResetExpires: {
    type: Date,
    select: false,
  },
}, {
  timestamps: true,
});

// 비밀번호 해싱 (저장 전)
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// 비밀번호 비교 메서드
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw error;
  }
};

// JSON 변환 시 민감한 정보 제거
userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  delete obj.refreshToken;
  return obj;
};

const User = mongoose.model('User', userSchema);

export default User;
