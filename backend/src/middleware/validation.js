import Joi from 'joi';
import logger from '../utils/logger.js';

// 유효성 검증 미들웨어 팩토리
export const validate = (schema) => {
  return (req, res, next) => {
    logger.debug(`Validation: ${req.method} ${req.originalUrl}`);

    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      // 검증 실패 로깅
      logger.warn(`Validation failed: ${req.originalUrl}`);
      logger.warn(`Validation errors: ${JSON.stringify(errors)}`);

      return res.status(400).json({
        success: false,
        message: '입력값 검증 실패',
        errors,
      });
    }

    req.validatedBody = value;
    next();
  };
};

// 회원가입 검증 스키마
export const registerSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': '올바른 이메일 형식이 아닙니다',
    'any.required': '이메일을 입력해주세요',
  }),
  password: Joi.string().min(6).required().messages({
    'string.min': '비밀번호는 최소 6자 이상이어야 합니다',
    'any.required': '비밀번호를 입력해주세요',
  }),
  name: Joi.string().required().messages({
    'any.required': '이름을 입력해주세요',
  }),
  phone: Joi.string().pattern(/^01[0-9]-?[0-9]{3,4}-?[0-9]{4}$/).allow(null, '').optional().messages({
    'string.pattern.base': '올바른 전화번호 형식이 아닙니다',
  }),
  consents: Joi.array().items(
    Joi.object({
      consentId: Joi.string().required(),
      agreed: Joi.boolean().required(),
    })
  ).required(),
});

// 로그인 검증 스키마
export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

// 동의서 생성 검증 스키마
export const consentSchema = Joi.object({
  title: Joi.string().required(),
  content: Joi.string().required(),
  type: Joi.string().valid('terms', 'privacy', 'marketing', 'push').required(),
  required: Joi.boolean().default(false),
  version: Joi.string().default('1.0'),
  order: Joi.number().default(0),
});

// 관심단지 추가 검증 스키마
export const watchlistSchema = Joi.object({
  apartmentName: Joi.string().required(),
  region: Joi.string().required(),
  dong: Joi.string().allow('', null).optional(),
  area: Joi.number().optional(),
  pyeong: Joi.number().optional(),
  buildYear: Joi.number().integer().min(1900).max(2100).optional(),
  latestPrice: Joi.number().min(0).optional(),
  latestDealDate: Joi.string().allow('', null).optional(),
  thresholdPrice: Joi.number().min(0).default(0),
  alertEnabled: Joi.boolean().default(true),
  memo: Joi.string().max(200).allow('', null).optional(),
});

// 아파트 분석 검증 스키마
export const analyzeSchema = Joi.object({
  query: Joi.string().min(2).max(100).required().messages({
    'string.min': '검색어는 최소 2자 이상이어야 합니다',
    'string.max': '검색어는 최대 100자까지 가능합니다',
    'any.required': '검색어를 입력해주세요',
  }),
  selected_area: Joi.number().integer().min(1).max(500).optional(),
});

// 비밀번호 재설정 요청 스키마
export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
});

// 비밀번호 재설정 스키마
export const resetPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
  code: Joi.string().length(6).required(),
  newPassword: Joi.string().min(6).required(),
});

// 프로필 수정 검증 스키마
export const updateProfileSchema = Joi.object({
  name: Joi.string().min(1).max(50).optional(),
  phone: Joi.string().pattern(/^01[0-9]-?[0-9]{3,4}-?[0-9]{4}$/).allow(null, '').optional(),
  pushEnabled: Joi.boolean().optional(),
});

// 푸시 발송 검증 스키마
export const pushSchema = Joi.object({
  title: Joi.string().max(100).required(),
  body: Joi.string().max(1000).required(),
  type: Joi.string().valid('all', 'specific').default('all'),
  targetUsers: Joi.array().items(Joi.string()).when('type', {
    is: 'specific',
    then: Joi.required(),
  }),
  data: Joi.object().optional(),
});
