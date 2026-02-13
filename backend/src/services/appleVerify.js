import logger from '../utils/logger.js';

/**
 * Apple App Store 영수증 검증
 *
 * App Store Server API v2 (JWT 기반) 사용
 * 환경변수:
 *   APPLE_SHARED_SECRET - App Store shared secret
 *   APPLE_BUNDLE_ID - 앱 번들 ID
 *   NODE_ENV - sandbox/production 분기
 */

// Apple 검증 URL
const APPLE_VERIFY_URL = {
  production: 'https://buy.itunes.apple.com/verifyReceipt',
  sandbox: 'https://sandbox.itunes.apple.com/verifyReceipt',
};

/**
 * Apple 영수증 검증
 * @param {string} receiptData - Base64 인코딩된 영수증 데이터
 * @param {string} productId - 기대하는 상품 ID (optional, 복원 시 없을 수 있음)
 * @returns {Object} { valid, transactionId, originalTransactionId, expiresAt, message }
 */
export async function verifyAppleReceipt(receiptData, productId) {
  try {
    const sharedSecret = process.env.APPLE_SHARED_SECRET;
    if (!sharedSecret) {
      logger.error('[Apple 검증] APPLE_SHARED_SECRET 환경변수 미설정');
      return { valid: false, message: 'Apple 결제 검증 설정이 되어있지 않습니다.' };
    }

    const requestBody = {
      'receipt-data': receiptData,
      password: sharedSecret,
      'exclude-old-transactions': true,
    };

    // Production에 먼저 요청, 21007 응답 시 Sandbox로 재시도
    let url = APPLE_VERIFY_URL.production;
    if (process.env.NODE_ENV !== 'production') {
      url = APPLE_VERIFY_URL.sandbox;
    }

    let response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });
    let result = await response.json();

    // Status 21007 = sandbox receipt sent to production
    if (result.status === 21007) {
      response = await fetch(APPLE_VERIFY_URL.sandbox, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      result = await response.json();
    }

    if (result.status !== 0) {
      logger.warn(`[Apple 검증] 실패 status: ${result.status}`);
      return {
        valid: false,
        message: `Apple 영수증 검증 실패 (status: ${result.status})`,
      };
    }

    // 번들 ID 확인
    const bundleId = process.env.APPLE_BUNDLE_ID;
    if (bundleId && result.receipt?.bundle_id !== bundleId) {
      logger.warn(`[Apple 검증] 번들 ID 불일치: ${result.receipt?.bundle_id}`);
      return { valid: false, message: '번들 ID가 일치하지 않습니다.' };
    }

    // 최신 구독 정보에서 관련 트랜잭션 찾기
    const latestInfo = result.latest_receipt_info || [];
    let matchedTransaction = null;

    if (productId) {
      // 상품 ID가 지정된 경우 해당 상품의 최신 트랜잭션
      matchedTransaction = latestInfo
        .filter(t => t.product_id === productId)
        .sort((a, b) => parseInt(b.purchase_date_ms) - parseInt(a.purchase_date_ms))[0];
    }

    if (!matchedTransaction && latestInfo.length > 0) {
      // 전체 중 가장 최신 구독
      matchedTransaction = latestInfo
        .sort((a, b) => parseInt(b.purchase_date_ms) - parseInt(a.purchase_date_ms))[0];
    }

    if (!matchedTransaction) {
      return { valid: false, message: '유효한 구독 트랜잭션을 찾을 수 없습니다.' };
    }

    const expiresDateMs = parseInt(matchedTransaction.expires_date_ms);
    const expiresAt = new Date(expiresDateMs);

    // 만료 체크
    if (expiresAt < new Date()) {
      return { valid: false, message: '구독이 만료되었습니다.' };
    }

    logger.info(`[Apple 검증] 성공: txn=${matchedTransaction.transaction_id}, expires=${expiresAt.toISOString()}`);

    return {
      valid: true,
      transactionId: matchedTransaction.transaction_id,
      originalTransactionId: matchedTransaction.original_transaction_id,
      expiresAt,
      productId: matchedTransaction.product_id,
    };
  } catch (error) {
    logger.error('[Apple 검증] 오류:', error);
    return { valid: false, message: '영수증 검증 중 오류가 발생했습니다.' };
  }
}
