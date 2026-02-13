import logger from '../utils/logger.js';

/**
 * Google Play 영수증 검증
 *
 * Google Play Developer API 사용
 * 환경변수:
 *   GOOGLE_SERVICE_ACCOUNT_KEY - JSON 서비스 계정 키 (Base64 인코딩)
 *   GOOGLE_PACKAGE_NAME - 앱 패키지명
 */

/**
 * Google 서비스 계정으로 Access Token 발급
 */
async function getGoogleAccessToken() {
  const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!keyBase64) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY 환경변수 미설정');
  }

  const keyJson = JSON.parse(Buffer.from(keyBase64, 'base64').toString('utf-8'));

  // JWT 생성 (서비스 계정 인증)
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: keyJson.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })).toString('base64url');

  // RS256 서명
  const { createSign } = await import('crypto');
  const sign = createSign('RSA-SHA256');
  sign.update(`${header}.${payload}`);
  const signature = sign.sign(keyJson.private_key, 'base64url');

  const jwtToken = `${header}.${payload}.${signature}`;

  // Access Token 교환
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwtToken}`,
  });

  const data = await response.json();
  if (!data.access_token) {
    throw new Error(`Google OAuth 실패: ${JSON.stringify(data)}`);
  }

  return data.access_token;
}

/**
 * Google Play 영수증 검증
 * @param {string} purchaseToken - Google Play 구매 토큰
 * @param {string} productId - 상품 ID (optional, 복원 시 없을 수 있음)
 * @returns {Object} { valid, transactionId, originalTransactionId, expiresAt, message }
 */
export async function verifyGoogleReceipt(purchaseToken, productId) {
  try {
    const packageName = process.env.GOOGLE_PACKAGE_NAME;
    if (!packageName) {
      logger.error('[Google 검증] GOOGLE_PACKAGE_NAME 환경변수 미설정');
      return { valid: false, message: 'Google 결제 검증 설정이 되어있지 않습니다.' };
    }

    if (!productId) {
      return { valid: false, message: '상품 ID가 필요합니다.' };
    }

    const accessToken = await getGoogleAccessToken();

    // Google Play Developer API - 구독 정보 조회
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${productId}/tokens/${purchaseToken}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.warn(`[Google 검증] API 오류 (${response.status}): ${errorText}`);
      return { valid: false, message: 'Google Play 영수증 검증 실패' };
    }

    const subscription = await response.json();

    // 결제 상태 확인
    // paymentState: 0=미결제, 1=결제완료, 2=무료체험, 3=업그레이드/다운그레이드 대기
    if (subscription.paymentState === undefined && !subscription.expiryTimeMillis) {
      return { valid: false, message: '유효하지 않은 구독 정보입니다.' };
    }

    const expiresAt = new Date(parseInt(subscription.expiryTimeMillis));

    // 만료 체크
    if (expiresAt < new Date()) {
      return { valid: false, message: '구독이 만료되었습니다.' };
    }

    // 취소 체크
    if (subscription.cancelReason !== undefined && subscription.cancelReason !== null) {
      logger.info(`[Google 검증] 취소된 구독 (reason: ${subscription.cancelReason}), 만료일까지 유효`);
    }

    const transactionId = subscription.orderId || purchaseToken;
    const originalTransactionId = subscription.linkedPurchaseToken || transactionId;

    logger.info(`[Google 검증] 성공: order=${transactionId}, expires=${expiresAt.toISOString()}`);

    return {
      valid: true,
      transactionId,
      originalTransactionId,
      expiresAt,
      productId,
    };
  } catch (error) {
    logger.error('[Google 검증] 오류:', error);
    return { valid: false, message: '영수증 검증 중 오류가 발생했습니다.' };
  }
}
