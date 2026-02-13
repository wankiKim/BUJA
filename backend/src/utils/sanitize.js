/**
 * XSS 새니타이징 유틸리티
 * HTML 태그 및 위험한 문자를 이스케이프
 */

const HTML_ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
};

/**
 * 문자열에서 HTML 엔티티를 이스케이프
 */
export function escapeHtml(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

/**
 * 객체의 모든 문자열 필드를 재귀적으로 새니타이징
 */
export function sanitizeObject(obj) {
  if (typeof obj === 'string') return escapeHtml(obj);
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  if (obj && typeof obj === 'object') {
    const result = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = sanitizeObject(value);
    }
    return result;
  }
  return obj;
}

/**
 * Express 미들웨어: req.body의 문자열 필드를 XSS 새니타이징
 * password 등 인증 필드는 제외
 */
export function sanitizeMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    const skipFields = new Set(['password', 'currentPassword', 'newPassword', 'refreshToken', 'receiptData', 'pushToken']);
    for (const [key, value] of Object.entries(req.body)) {
      if (!skipFields.has(key) && typeof value === 'string') {
        req.body[key] = escapeHtml(value);
      }
    }
  }
  next();
}
