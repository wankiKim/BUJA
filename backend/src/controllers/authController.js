import crypto from 'crypto';
import User from '../models/User.js';
import Consent from '../models/Consent.js';
import { generateTokens, verifyRefreshToken } from '../middleware/auth.js';
import logger from '../utils/logger.js';

// 회원가입
export const register = async (req, res) => {
  try {
    const { email, password, name, phone, consents } = req.validatedBody;

    // 이메일 중복 체크
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: '이미 사용 중인 이메일입니다',
      });
    }

    // 필수 동의 항목 체크
    const requiredConsents = await Consent.find({ required: true, active: true });
    for (const rc of requiredConsents) {
      const userConsent = consents.find(c => c.consentId === rc._id.toString());
      if (!userConsent || !userConsent.agreed) {
        return res.status(400).json({
          success: false,
          message: `필수 동의 항목에 동의해주세요: ${rc.title}`,
        });
      }
    }

    // 동의 정보 변환
    const consentData = consents.map(c => ({
      consentId: c.consentId,
      agreed: c.agreed,
      agreedAt: c.agreed ? new Date() : null,
    }));

    // 사용자 생성
    const user = await User.create({
      email,
      password,
      name,
      phone,
      consents: consentData,
    });

    // 토큰 생성
    const { accessToken, refreshToken } = generateTokens(user._id);

    // Refresh Token 저장
    user.refreshToken = refreshToken;
    await user.save();

    logger.info(`New user registered: ${email}`);

    res.status(201).json({
      success: true,
      message: '회원가입이 완료되었습니다',
      data: {
        user: {
          id: user._id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        accessToken,
        refreshToken,
      },
    });

  } catch (error) {
    logger.error('Register error:', error);
    res.status(500).json({
      success: false,
      message: '회원가입 중 오류가 발생했습니다',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

// 로그인
export const login = async (req, res) => {
  try {
    const { email, password } = req.validatedBody;

    // 사용자 조회 (password 필드 포함)
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: '등록되지 않은 이메일입니다.',
        errorCode: 'USER_NOT_FOUND',
      });
    }

    // 계정 활성화 확인
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: '비활성화된 계정입니다. 관리자에게 문의해주세요.',
        errorCode: 'ACCOUNT_DISABLED',
      });
    }

    // 비밀번호 확인
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: '비밀번호가 올바르지 않습니다.',
        errorCode: 'INVALID_PASSWORD',
      });
    }

    // 토큰 생성
    const { accessToken, refreshToken } = generateTokens(user._id);

    // Refresh Token 저장 및 마지막 로그인 시간 업데이트
    user.refreshToken = refreshToken;
    user.lastLoginAt = new Date();
    await user.save();

    logger.info(`User logged in: ${email}`);

    res.json({
      success: true,
      message: '로그인 성공',
      data: {
        user: {
          id: user._id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        accessToken,
        refreshToken,
      },
    });

  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: '로그인 중 오류가 발생했습니다',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

// 토큰 갱신
export const refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh Token이 필요합니다',
      });
    }

    // Refresh Token 검증
    const decoded = verifyRefreshToken(refreshToken);

    // 사용자 조회
    const user = await User.findById(decoded.userId).select('+refreshToken');

    if (!user || user.refreshToken !== refreshToken) {
      return res.status(401).json({
        success: false,
        message: '유효하지 않은 Refresh Token입니다',
      });
    }

    // 새 토큰 생성
    const tokens = generateTokens(user._id);

    // 새 Refresh Token 저장
    user.refreshToken = tokens.refreshToken;
    await user.save();

    res.json({
      success: true,
      data: tokens,
    });

  } catch (error) {
    logger.error('Token refresh error:', error);
    res.status(401).json({
      success: false,
      message: '토큰 갱신 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

// 로그아웃
export const logout = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (user) {
      user.refreshToken = null;
      await user.save();
    }

    res.json({
      success: true,
      message: '로그아웃되었습니다',
    });

  } catch (error) {
    logger.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: '로그아웃 중 오류가 발생했습니다',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

// 내 정보 조회
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    res.json({
      success: true,
      data: user,
    });

  } catch (error) {
    logger.error('Get me error:', error);
    res.status(500).json({
      success: false,
      message: '사용자 정보 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

// 프로필 수정
export const updateProfile = async (req, res) => {
  try {
    const { name, phone, pushEnabled } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;
    if (pushEnabled !== undefined) updateData.pushEnabled = !!pushEnabled;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: '수정할 항목을 입력해주세요.',
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updateData,
      { new: true, select: '-password -refreshToken' }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '사용자를 찾을 수 없습니다.',
      });
    }

    logger.info(`[프로필 수정] ${user.email}`);

    res.json({
      success: true,
      message: '프로필이 수정되었습니다.',
      data: user,
    });
  } catch (error) {
    logger.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: '프로필 수정 중 오류가 발생했습니다.',
    });
  }
};

// 비밀번호 변경
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: '현재 비밀번호와 새 비밀번호를 입력해주세요.',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: '새 비밀번호는 최소 6자 이상이어야 합니다.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '사용자를 찾을 수 없습니다.',
      });
    }

    const isValid = await user.comparePassword(currentPassword);
    if (!isValid) {
      return res.status(401).json({
        success: false,
        message: '현재 비밀번호가 올바르지 않습니다.',
      });
    }

    user.password = newPassword;
    await user.save();

    logger.info(`[비밀번호 변경] ${user.email}`);

    res.json({
      success: true,
      message: '비밀번호가 변경되었습니다.',
    });
  } catch (error) {
    logger.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: '비밀번호 변경 중 오류가 발생했습니다.',
    });
  }
};

// 비밀번호 재설정 요청 (6자리 코드 발급)
export const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: '이메일을 입력해주세요.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      // 보안: 사용자 존재 여부를 노출하지 않음
      return res.json({ success: true, message: '해당 이메일로 인증 코드가 발송되었습니다.' });
    }

    // 6자리 인증 코드 생성
    const resetCode = crypto.randomInt(100000, 999999).toString();
    const resetToken = crypto.createHash('sha256').update(resetCode).digest('hex');

    user.passwordResetToken = resetToken;
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000); // 15분
    await user.save();

    // TODO: 실제 이메일 발송 (nodemailer 등)
    // 개발 단계에서는 로그로 코드 확인
    logger.info(`[비밀번호 재설정] ${email} - 인증코드: ${resetCode}`);

    res.json({
      success: true,
      message: '해당 이메일로 인증 코드가 발송되었습니다.',
      // 개발 모드에서만 코드 반환
      ...(process.env.NODE_ENV === 'development' && { devCode: resetCode }),
    });
  } catch (error) {
    logger.error('Request password reset error:', error);
    res.status(500).json({ success: false, message: '비밀번호 재설정 요청 중 오류가 발생했습니다.' });
  }
};

// 비밀번호 재설정 (코드 검증 + 새 비밀번호 설정)
export const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || !code || !newPassword) {
      return res.status(400).json({ success: false, message: '이메일, 인증코드, 새 비밀번호를 모두 입력해주세요.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: '새 비밀번호는 최소 6자 이상이어야 합니다.' });
    }

    const hashedCode = crypto.createHash('sha256').update(code).digest('hex');

    const user = await User.findOne({
      email,
      passwordResetToken: hashedCode,
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordResetToken +passwordResetExpires');

    if (!user) {
      return res.status(400).json({ success: false, message: '인증코드가 유효하지 않거나 만료되었습니다.' });
    }

    user.password = newPassword;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    logger.info(`[비밀번호 재설정 완료] ${email}`);

    res.json({ success: true, message: '비밀번호가 재설정되었습니다. 새 비밀번호로 로그인해주세요.' });
  } catch (error) {
    logger.error('Reset password error:', error);
    res.status(500).json({ success: false, message: '비밀번호 재설정 중 오류가 발생했습니다.' });
  }
};

// FCM 푸시 토큰 업데이트
export const updatePushToken = async (req, res) => {
  try {
    const { pushToken } = req.body;

    if (!pushToken) {
      return res.status(400).json({
        success: false,
        message: 'pushToken이 필요합니다',
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '사용자를 찾을 수 없습니다',
      });
    }

    user.pushToken = pushToken;
    user.pushEnabled = true; // FCM 토큰 등록 시 자동으로 알림 활성화
    await user.save();

    logger.info(`Push token updated for user: ${user.email}`);

    res.json({
      success: true,
      message: '푸시 토큰이 등록되었습니다',
    });

  } catch (error) {
    logger.error('Update push token error:', error);
    res.status(500).json({
      success: false,
      message: '푸시 토큰 등록 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};
