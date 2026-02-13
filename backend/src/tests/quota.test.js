import { getEffectiveTier, getTodayString } from '../middleware/quota.js';

describe('getEffectiveTier', () => {
  test('membership이 없으면 free를 반환한다', () => {
    expect(getEffectiveTier({})).toBe('free');
    expect(getEffectiveTier({ membership: null })).toBe('free');
  });

  test('tier가 free이면 free를 반환한다', () => {
    expect(getEffectiveTier({ membership: { tier: 'free' } })).toBe('free');
  });

  test('유효한 gold tier를 반환한다', () => {
    const futureDate = new Date(Date.now() + 86400000);
    expect(getEffectiveTier({ membership: { tier: 'gold', expiresAt: futureDate } })).toBe('gold');
  });

  test('만료된 gold tier는 free를 반환한다', () => {
    const pastDate = new Date(Date.now() - 86400000);
    expect(getEffectiveTier({ membership: { tier: 'gold', expiresAt: pastDate } })).toBe('free');
  });

  test('유효한 vip tier를 반환한다', () => {
    const futureDate = new Date(Date.now() + 86400000);
    expect(getEffectiveTier({ membership: { tier: 'vip', expiresAt: futureDate } })).toBe('vip');
  });

  test('expiresAt 없는 유료 tier는 유효하다', () => {
    expect(getEffectiveTier({ membership: { tier: 'gold' } })).toBe('gold');
  });
});

describe('getTodayString', () => {
  test('YYYY-MM-DD 형식 문자열을 반환한다', () => {
    const result = getTodayString();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
