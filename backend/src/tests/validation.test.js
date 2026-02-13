import { registerSchema, loginSchema, analyzeSchema, watchlistSchema } from '../middleware/validation.js';

describe('registerSchema', () => {
  test('올바른 입력을 통과시킨다', () => {
    const { error } = registerSchema.validate({
      email: 'test@example.com',
      password: '123456',
      name: '테스트',
      consents: [{ consentId: '507f1f77bcf86cd799439011', agreed: true }],
    });
    expect(error).toBeUndefined();
  });

  test('이메일 형식이 잘못되면 실패한다', () => {
    const { error } = registerSchema.validate({
      email: 'not-email',
      password: '123456',
      name: '테스트',
      consents: [],
    });
    expect(error).toBeDefined();
  });

  test('비밀번호 6자 미만이면 실패한다', () => {
    const { error } = registerSchema.validate({
      email: 'test@example.com',
      password: '12345',
      name: '테스트',
      consents: [],
    });
    expect(error).toBeDefined();
  });
});

describe('loginSchema', () => {
  test('올바른 입력을 통과시킨다', () => {
    const { error } = loginSchema.validate({ email: 'test@example.com', password: 'pass123' });
    expect(error).toBeUndefined();
  });

  test('이메일 누락 시 실패한다', () => {
    const { error } = loginSchema.validate({ password: 'pass123' });
    expect(error).toBeDefined();
  });
});

describe('analyzeSchema', () => {
  test('올바른 쿼리를 통과시킨다', () => {
    const { error } = analyzeSchema.validate({ query: '서울 잠실 엘스' });
    expect(error).toBeUndefined();
  });

  test('1자 미만 쿼리는 실패한다', () => {
    const { error } = analyzeSchema.validate({ query: '가' });
    expect(error).toBeDefined();
  });

  test('100자 초과 쿼리는 실패한다', () => {
    const { error } = analyzeSchema.validate({ query: 'a'.repeat(101) });
    expect(error).toBeDefined();
  });

  test('selected_area 옵션을 허용한다', () => {
    const { error } = analyzeSchema.validate({ query: '서울 잠실 엘스', selected_area: 84 });
    expect(error).toBeUndefined();
  });
});

describe('watchlistSchema', () => {
  test('올바른 입력을 통과시킨다', () => {
    const { error } = watchlistSchema.validate({ apartmentName: '잠실엘스', region: '서울 송파구' });
    expect(error).toBeUndefined();
  });

  test('아파트명 누락 시 실패한다', () => {
    const { error } = watchlistSchema.validate({ region: '서울 송파구' });
    expect(error).toBeDefined();
  });

  test('메모 200자 초과 시 실패한다', () => {
    const { error } = watchlistSchema.validate({
      apartmentName: '잠실엘스',
      region: '서울',
      memo: 'a'.repeat(201),
    });
    expect(error).toBeDefined();
  });
});
