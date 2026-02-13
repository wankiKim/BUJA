import { getMessaging } from '../config/firebase.js';
import PushNotification from '../models/PushNotification.js';
import User from '../models/User.js';
import logger from '../utils/logger.js';

/**
 * 푸시 알림 전송
 */
export const sendPushNotification = async ({ title, body, tokens, data = {} }) => {
  const messaging = getMessaging();

  if (!messaging) {
    logger.error('Firebase messaging not initialized');
    return { success: false, error: 'Firebase not initialized' };
  }

  if (!tokens || tokens.length === 0) {
    return { success: false, error: 'No tokens provided' };
  }

  const message = {
    notification: {
      title,
      body,
    },
    data: {
      ...data,
      timestamp: new Date().toISOString(),
    },
    tokens: Array.isArray(tokens) ? tokens : [tokens],
  };

  try {
    const response = await messaging.sendMulticast(message);

    logger.info(`Push sent - Success: ${response.successCount}, Failed: ${response.failureCount}`);

    return {
      success: true,
      successCount: response.successCount,
      failureCount: response.failureCount,
      responses: response.responses,
    };

  } catch (error) {
    logger.error('Push notification error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
};

/**
 * 전체 사용자에게 푸시 전송
 */
export const sendToAllUsers = async ({ title, body, data, sentBy }) => {
  try {
    // 푸시 허용 및 토큰이 있는 사용자 조회
    const users = await User.find({
      pushEnabled: true,
      pushToken: { $exists: true, $ne: null },
    });

    if (users.length === 0) {
      return {
        success: false,
        message: '푸시를 받을 사용자가 없습니다',
      };
    }

    const tokens = users.map(u => u.pushToken);

    // 푸시 전송
    const result = await sendPushNotification({ title, body, tokens, data });

    // 기록 저장
    await PushNotification.create({
      title,
      body,
      type: 'all',
      targetUsers: users.map(u => u._id),
      data,
      sentCount: result.successCount || 0,
      failedCount: result.failureCount || 0,
      sentBy,
    });

    return {
      success: true,
      sentCount: result.successCount,
      failedCount: result.failureCount,
    };

  } catch (error) {
    logger.error('Send to all users error:', error);
    throw error;
  }
};

/**
 * 특정 사용자들에게 푸시 전송
 */
export const sendToSpecificUsers = async ({ title, body, userIds, data, sentBy }) => {
  try {
    const users = await User.find({
      _id: { $in: userIds },
      pushEnabled: true,
      pushToken: { $exists: true, $ne: null },
    });

    if (users.length === 0) {
      return {
        success: false,
        message: '푸시를 받을 사용자가 없습니다',
      };
    }

    const tokens = users.map(u => u.pushToken);

    const result = await sendPushNotification({ title, body, tokens, data });

    await PushNotification.create({
      title,
      body,
      type: 'specific',
      targetUsers: users.map(u => u._id),
      data,
      sentCount: result.successCount || 0,
      failedCount: result.failureCount || 0,
      sentBy,
    });

    return {
      success: true,
      sentCount: result.successCount,
      failedCount: result.failureCount,
    };

  } catch (error) {
    logger.error('Send to specific users error:', error);
    throw error;
  }
};

/**
 * 관심단지 가격 알림 전송
 */
export const sendWatchlistAlert = async ({ userId, apartmentName, region, currentPrice, thresholdPrice }) => {
  try {
    const user = await User.findById(userId);

    if (!user || !user.pushEnabled || !user.pushToken) {
      return { success: false };
    }

    const title = '관심단지 가격 알림';
    const body = `${region} ${apartmentName}이(가) 설정가 이하로 거래되었습니다! (${currentPrice}억원)`;

    const result = await sendPushNotification({
      title,
      body,
      tokens: [user.pushToken],
      data: {
        type: 'watchlist',
        apartmentName,
        region,
        currentPrice: currentPrice.toString(),
        thresholdPrice: thresholdPrice.toString(),
      },
    });

    if (result.success) {
      await PushNotification.create({
        title,
        body,
        type: 'watchlist',
        targetUsers: [userId],
        data: { apartmentName, region, currentPrice, thresholdPrice },
        sentCount: 1,
      });
    }

    return result;

  } catch (error) {
    logger.error('Send watchlist alert error:', error);
    throw error;
  }
};
