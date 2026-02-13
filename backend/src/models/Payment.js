import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  platform: {
    type: String,
    enum: ['apple', 'google', 'admin'],
    required: true,
  },
  productId: {
    type: String,
    required: true, // 'buja_gold_monthly', 'buja_vip_monthly'
  },
  transactionId: {
    type: String,
    unique: true,
    sparse: true, // admin 부여 시 null 허용
  },
  originalTransactionId: String,
  tier: {
    type: String,
    enum: ['gold', 'vip'],
    required: true,
  },
  amount: Number,
  currency: {
    type: String,
    default: 'KRW',
  },
  status: {
    type: String,
    enum: ['active', 'expired', 'cancelled', 'refunded'],
    default: 'active',
  },
  receiptData: String,
  verifiedAt: Date,
  expiresAt: Date,
}, {
  timestamps: true,
});

paymentSchema.index({ userId: 1, status: 1 });
paymentSchema.index({ expiresAt: 1 });

const Payment = mongoose.model('Payment', paymentSchema);

export default Payment;
