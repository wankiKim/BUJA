/**
 * AppConfig Seed 스크립트
 * 브랜드, 동의어, Pet Name 등 설정 데이터를 DB에 저장
 *
 * 실행: node backend/src/scripts/seedAppConfig.js
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import AppConfig from '../models/AppConfig.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../../.env') });

const configs = [
  {
    key: 'brands',
    description: '아파트 브랜드명 목록 (우선순위 순, 긴 것부터 매칭)',
    value: [
      '모아미래도', '모아엘가', '모아',
      '푸르지오', '자이', '래미안', '힐스테이트', 'e편한세상', '아이파크',
      '롯데캐슬', '두산위브', '포레나', '센트레빌', '꿈에그린',
      '반도유보라', '대방노블랜드', '우미린', '코오롱하늘채', '동문굿모닝힐',
      '대우푸르지오', '호반베르디움', '한화꿈에그린', '세종그린',
      '아크로', '디에이치', '위브더제니스', '엘크루', '갤러리아포레',
      '더샵', '트리플하이츠', '센텀', '파크뷰', '리버뷰', '호반',
      '해링턴', '아너스빌', '자연앤', '동원로얄듀크',
      '한신더휴', '한라비발디', '금성백조', '중흥S클래스', '부영',
      '현대', '삼성', '대림', '쌍용', '한양', '벽산',
    ],
  },
  {
    key: 'synonyms',
    description: '동음이의어/약어 매핑 (양방향)',
    value: {
      '자이': ['Xi', 'xi', 'XI'],
      'Xi': ['자이'],
      'e편한세상': ['이편한세상', 'E편한세상'],
      '이편한세상': ['e편한세상', 'E편한세상'],
      '래미안': ['레미안', 'Raemian'],
      '레미안': ['래미안'],
      '푸르지오': ['prugio', 'Prugio'],
      '아이파크': ['I-Park', 'iPark', 'ipark'],
      '힐스테이트': ['Hillstate', 'hillstate'],
      '위브': ["We've", 'weve'],
      '더샵': ['The Sharp', 'thesharp'],
      '디에이치': ['DH', 'dh'],
      '아크로': ['ACRO', 'acro'],
    },
  },
  {
    key: 'petNames',
    description: '아파트명 접두/접미사 (Pet Name)',
    value: [
      '센트럴타운', '센트럴', '포레', '퍼스티어', '파크', '시티', '타워', '스위트',
      '프리미엄', '더', '스테이지', '어울림', '아너스', '더원', '스카이',
      '테라스', '더퍼스트', '포레스타', '센텀', '써밋', '데시앙', 'SK뷰',
      '어반', '레이크', '밸리', '힐', '가든', '플라자', '빌', '뷰',
      '그랑', '에듀', '하이츠', '팰리스', '리버', '프레스티지',
    ],
  },
  {
    key: 'compoundBrands',
    description: '복합 브랜드명 분리 패턴',
    value: [
      { pattern: '힐스테이트푸르지오', parts: ['힐스테이트', '푸르지오'] },
      { pattern: '래미안자이', parts: ['래미안', '자이', 'Xi'] },
      { pattern: '푸르지오자이', parts: ['푸르지오', '자이', 'Xi'] },
      { pattern: '자이푸르지오', parts: ['자이', 'Xi', '푸르지오'] },
      { pattern: '힐스테이트자이', parts: ['힐스테이트', '자이', 'Xi'] },
      { pattern: 'e편한세상자이', parts: ['e편한세상', '이편한세상', '자이', 'Xi'] },
      { pattern: '아이파크자이', parts: ['아이파크', '자이', 'Xi'] },
      { pattern: '롯데캐슬자이', parts: ['롯데캐슬', '자이', 'Xi'] },
    ],
  },
  {
    key: 'popularRegions',
    description: '인기 지역 목록 (크론잡에서 사용)',
    value: [
      '서울 강남', '서울 서초', '서울 송파', '서울 마포', '서울 용산',
      '수원 영통', '성남 분당', '용인 수지', '화성', '천안',
    ],
  },
  {
    key: 'tierLimits',
    description: '등급별 일일 검색 제한 횟수',
    value: { free: 10, gold: 30, vip: 100 },
  },
  {
    key: 'tierPrices',
    description: '등급별 월간 구독 가격 (원)',
    value: { gold: 3000, vip: 10000 },
  },
];

async function seed() {
  console.log('=== AppConfig Seed 시작 ===');

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB 연결 완료');

  for (const config of configs) {
    await AppConfig.set(config.key, config.value, config.description);
    console.log(`  [${config.key}] 저장 완료`);
  }

  // 검증
  await AppConfig.loadCache();
  console.log('\n=== 검증 ===');
  for (const config of configs) {
    const val = AppConfig.get(config.key);
    const summary = Array.isArray(val) ? `${val.length}개` : `${Object.keys(val).length}개 키`;
    console.log(`  ${config.key}: ${summary}`);
  }

  await mongoose.disconnect();
  console.log('\n=== Seed 완료 ===');
}

seed().catch((err) => {
  console.error('Seed 오류:', err);
  process.exit(1);
});
