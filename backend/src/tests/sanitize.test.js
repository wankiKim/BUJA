import { escapeHtml, sanitizeObject } from '../utils/sanitize.js';

describe('escapeHtml', () => {
  test('HTML 태그를 이스케이프한다', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  test('일반 문자열은 변경하지 않는다', () => {
    expect(escapeHtml('서울 잠실 엘스')).toBe('서울 잠실 엘스');
  });

  test('빈 문자열은 빈 문자열을 반환한다', () => {
    expect(escapeHtml('')).toBe('');
  });

  test('문자열이 아닌 값은 그대로 반환한다', () => {
    expect(escapeHtml(123)).toBe(123);
    expect(escapeHtml(null)).toBe(null);
    expect(escapeHtml(undefined)).toBe(undefined);
  });

  test('& 문자를 이스케이프한다', () => {
    expect(escapeHtml('a&b')).toBe('a&amp;b');
  });

  test("작은따옴표를 이스케이프한다", () => {
    expect(escapeHtml("it's")).toBe("it&#x27;s");
  });
});

describe('sanitizeObject', () => {
  test('객체의 문자열 필드를 새니타이징한다', () => {
    const input = { name: '<b>test</b>', count: 5 };
    const result = sanitizeObject(input);
    expect(result.name).toBe('&lt;b&gt;test&lt;/b&gt;');
    expect(result.count).toBe(5);
  });

  test('배열을 재귀적으로 처리한다', () => {
    const input = ['<script>', 'normal'];
    const result = sanitizeObject(input);
    expect(result[0]).toBe('&lt;script&gt;');
    expect(result[1]).toBe('normal');
  });

  test('중첩 객체를 처리한다', () => {
    const input = { outer: { inner: '<img onerror="alert(1)">' } };
    const result = sanitizeObject(input);
    expect(result.outer.inner).toBe('&lt;img onerror=&quot;alert(1)&quot;&gt;');
  });
});
