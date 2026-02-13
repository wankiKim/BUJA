import Consent from '../models/Consent.js';
import logger from '../utils/logger.js';

/**
 * 활성화된 동의서 목록 조회 (회원가입용)
 */
export const getActiveConsents = async (req, res) => {
  try {
    const consents = await Consent.findActive();

    res.json({
      success: true,
      data: consents,
    });
  } catch (error) {
    logger.error('Get active consents error:', error);
    res.status(500).json({
      success: false,
      message: '동의서 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 동의서 상세 조회
 */
export const getConsentById = async (req, res) => {
  try {
    const { id } = req.params;

    const consent = await Consent.findById(id);

    if (!consent) {
      return res.status(404).json({
        success: false,
        message: '동의서를 찾을 수 없습니다.',
      });
    }

    res.json({
      success: true,
      data: consent,
    });
  } catch (error) {
    logger.error('Get consent error:', error);
    res.status(500).json({
      success: false,
      message: '동의서 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 모든 동의서 조회 (어드민용)
 */
export const getAllConsents = async (req, res) => {
  try {
    const consents = await Consent.find()
      .sort({ order: 1, createdAt: -1 })
      .populate('createdBy', 'name email');

    res.json({
      success: true,
      data: consents,
    });
  } catch (error) {
    logger.error('Get all consents error:', error);
    res.status(500).json({
      success: false,
      message: '동의서 조회 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 동의서 생성 (어드민용)
 */
export const createConsent = async (req, res) => {
  try {
    const { title, content, type, required, version, order } = req.validatedBody;

    const consent = await Consent.create({
      title,
      content,
      type,
      required: required || false,
      version: version || '1.0',
      order: order || 0,
      createdBy: req.user._id,
    });

    logger.info(`[동의서 생성] ${req.user.email}: ${title}`);

    res.status(201).json({
      success: true,
      message: '동의서가 생성되었습니다.',
      data: consent,
    });
  } catch (error) {
    logger.error('Create consent error:', error);
    res.status(500).json({
      success: false,
      message: '동의서 생성 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 동의서 수정 (어드민용)
 */
export const updateConsent = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, type, required, version, order, active } = req.body;

    const consent = await Consent.findById(id);

    if (!consent) {
      return res.status(404).json({
        success: false,
        message: '동의서를 찾을 수 없습니다.',
      });
    }

    if (title) consent.title = title;
    if (content) consent.content = content;
    if (type) consent.type = type;
    if (required !== undefined) consent.required = required;
    if (version) consent.version = version;
    if (order !== undefined) consent.order = order;
    if (active !== undefined) consent.active = active;

    await consent.save();

    logger.info(`[동의서 수정] ${req.user.email}: ${consent.title}`);

    res.json({
      success: true,
      message: '동의서가 수정되었습니다.',
      data: consent,
    });
  } catch (error) {
    logger.error('Update consent error:', error);
    res.status(500).json({
      success: false,
      message: '동의서 수정 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};

/**
 * 동의서 삭제 (어드민용)
 */
export const deleteConsent = async (req, res) => {
  try {
    const { id } = req.params;

    const consent = await Consent.findByIdAndDelete(id);

    if (!consent) {
      return res.status(404).json({
        success: false,
        message: '동의서를 찾을 수 없습니다.',
      });
    }

    logger.info(`[동의서 삭제] ${req.user.email}: ${consent.title}`);

    res.json({
      success: true,
      message: '동의서가 삭제되었습니다.',
    });
  } catch (error) {
    logger.error('Delete consent error:', error);
    res.status(500).json({
      success: false,
      message: '동의서 삭제 실패',
      ...(process.env.NODE_ENV === 'development' && { error: error.message }),
    });
  }
};
