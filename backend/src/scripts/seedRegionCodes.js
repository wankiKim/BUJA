/**
 * 지역코드 Seed 스크립트
 * nationwide-codes.json → RegionCode 컬렉션
 *
 * 실행: node backend/src/scripts/seedRegionCodes.js
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import RegionCode from '../models/RegionCode.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '../../.env') });

// 광역시/도 약칭 매핑
const CITY_SHORT = {
  '서울특별시': '서울',
  '부산광역시': '부산',
  '대구광역시': '대구',
  '인천광역시': '인천',
  '광주광역시': '광주',
  '대전광역시': '대전',
  '울산광역시': '울산',
  '세종특별자치시': '세종',
  '경기도': '경기',
  '강원특별자치도': '강원',
  '충청북도': '충북',
  '충청남도': '충남',
  '전북특별자치도': '전북',
  '전라남도': '전남',
  '경상북도': '경북',
  '경상남도': '경남',
  '제주특별자치도': '제주',
};

// 레거시 코드 매핑 (구 코드 → 신 코드, 양방향 검색 지원)
// 강원특별자치도: 42xxx(구) → 51xxx(신), 2023년 변경
// 전북특별자치도: 45xxx(행정코드) → 52xxx(국토부API), 2024년 변경
// 경상북도 군위군: 47720(구) → 대구 27720(신), 2023년 변경
const LEGACY_CODE_MAP = {
  // 강원 42→51
  '42110': '51110', '42130': '51130', '42150': '51150', '42170': '51170',
  '42190': '51190', '42210': '51210', '42230': '51230', '42720': '51720',
  '42730': '51730', '42750': '51750', '42760': '51760', '42770': '51770',
  '42780': '51780', '42790': '51790', '42800': '51800', '42810': '51810',
  '42820': '51820', '42830': '51830',
  // 전북 45→52 (국토교통부 실거래 API 코드)
  '45110': '52110', '45111': '52111', '45113': '52113',
  '45130': '52130', '45140': '52140', '45180': '52180', '45190': '52190',
  '45210': '52210', '45710': '52710', '45720': '52720', '45730': '52730',
  '45740': '52740', '45750': '52750', '45770': '52770', '45790': '52790',
  '45800': '52800',
  // 군위군: 경북 → 대구
  '47720': '27720',
};

// 상위 시 코드: 검색 시 하위 구 코드 전체로 확장
const PARENT_CITY_CODES = {
  '41110': ['41111', '41113', '41115', '41117'], // 수원시 → 4개 구
  '41130': ['41131', '41133', '41135'],           // 성남시 → 3개 구
  '41170': ['41171', '41173'],                     // 안양시 → 2개 구
  '41270': ['41271', '41273'],                     // 안산시 → 2개 구
  '41280': ['41281', '41285', '41287'],            // 고양시 → 3개 구
  '41460': ['41461', '41463', '41465'],            // 용인시 → 3개 구
  '43110': ['43111', '43112', '43113', '43114'],   // 청주시 → 4개 구
  '44130': ['44131', '44133'],                     // 천안시 → 2개 구
  '41190': ['41192', '41194', '41196'],              // 부천시 → 3개 구 (API용)
  '41590': ['41591', '41593', '41595'],              // 화성시 → 3개 구역 (API용)
  '52110': ['52111', '52113'],                       // 전주시 → 2개 구
  '47110': ['47111', '47113'],                     // 포항시 → 2개 구
  '48120': ['48121', '48123', '48125', '48127', '48129'], // 창원시 → 5개 구
};

// 동/읍/면 수준 별칭 (자주 검색되는 동네)
const DONG_ALIASES = {
  // 서울
  '11680': ['역삼', '대치', '삼성', '도곡', '개포', '일원', '수서', '세곡', '자곡', '율현', '압구정', '청담', '논현', '신사'],
  '11650': ['서초', '반포', '잠원', '방배', '양재', '내곡'],
  '11710': ['잠실', '가락', '문정', '장지', '방이', '오금', '송파', '풍납', '삼전', '석촌'],
  '11170': ['이태원', '한남', '이촌', '용산', '원효'],
  '11200': ['성수', '행당', '왕십리', '마장', '금호', '옥수', '응봉'],
  '11440': ['합정', '망원', '연남', '상수', '서교', '공덕'],
  '11560': ['여의도', '영등포', '당산', '문래', '양평'],
  '11215': ['건대', '자양', '구의', '광장', '능동'],
  '11230': ['회기', '전농', '답십리', '장안', '청량리'],
  '11350': ['상계', '중계', '하계', '월계', '공릉'],
  '11740': ['강일', '고덕', '명일', '둔촌', '암사', '천호'],
  '11470': ['목동', '신정', '신월'],
  '11500': ['마곡', '화곡', '등촌', '발산', '방화'],
  // 부산
  '26350': ['해운대', '우동', '중동', '좌동', '송정', '반여', '반송', '재송'],
  '26230': ['부전', '범천', '연지', '전포', '당감'],
  '26260': ['온천', '사직', '명륜', '안락', '명장'],
  // 대구
  '27260': ['수성', '범어', '만촌', '지산', '황금', '두산'],
  '27290': ['월배', '상인', '본동', '감삼', '죽전', '용산'],
  // 인천
  '28185': ['연수', '송도', '옥련', '동춘', '청학'],
  '28237': ['부평', '삼산', '산곡', '십정', '일신'],
  '28260': ['검단', '석남', '가좌', '신현', '경서'],
  // 경기
  '41590': ['봉담', '동탄', '병점', '반월', '향남', '태안', '남양', '매송', '기안', '진안'],
  '41591': ['동탄', '병점', '진안', '기안', '반송', '석우', '능동'],
  '41593': ['봉담', '향남', '매송', '비봉', '마도', '남양'],
  '41595': ['태안', '화산', '정남', '팔탄', '양감', '장안', '우정'],
  '41117': ['영통', '매탄', '망포', '신동', '이의', '원천'],
  '41115': ['매탄', '인계', '고등', '화서', '우만'],
  '41111': ['장안', '정자', '율전', '파장', '송죽', '조원'],
  '41113': ['권선', '세류', '평동', '금곡', '호매실', '탑동'],
  '41135': ['분당', '정자', '서현', '야탑', '판교', '이매', '수내', '백현', '운중'],
  '41131': ['수정', '수진', '태평', '신흥', '단대'],
  '41133': ['중원', '성남', '금광', '은행', '상대원'],
  '41465': ['수지', '죽전', '풍덕천', '동천', '성복', '신봉'],
  '41463': ['기흥', '구갈', '마북', '보라', '동백', '중동', '보정', '서천'],
  '41461': ['처인', '모현', '남사', '역북', '삼가'],
  '41360': ['별내', '다산', '호평', '평내', '금곡', '퇴계원', '화도', '진접'],
  '41450': ['미사', '감일', '풍산', '위례', '덕풍', '신장', '창우'],
  '41570': ['고촌', '풍무', '사우', '장기', '마산', '구래', '운양', '걸포'],
  '41480': ['운정', '교하', '문산', '금촌', '야당', '탄현'],
  '41281': ['덕양', '화정', '원당', '행신', '능곡', '성사', '신원'],
  '41285': ['일산', '마두', '백석', '정발산', '장항', '풍동', '식사'],
  '41287': ['대화', '일산', '주엽', '탄현'],
  '41190': ['중동', '상동', '원미', '소사', '원종', '역곡', '고강', '오정'],
  '41192': ['중동', '상동', '원미', '역곡', '약대', '심곡', '춘의'],
  '41194': ['소사', '범박', '역곡', '괴안', '송내'],
  '41196': ['오정', '고강', '원종', '내동', '삼정'],
  '41210': ['철산', '하안', '광명', '소하'],
  '41310': ['인창', '수택', '교문', '토평', '갈매'],
  // 충남
  '44133': ['불당', '쌍용', '백석', '두정', '성정', '성성', '차암', '업성'],
  '44131': ['신부', '청당', '원성', '구성', '봉명', '삼룡', '대흥'],
  '44200': ['배방', '탕정', '온양', '신창', '염치', '둔포'],
  // 강원 (51xxx 신 코드)
  '51110': ['퇴계', '석사', '효자', '후평', '신북', '동면'],
  '51130': ['단구', '무실', '반곡', '명륜', '개운', '태장', '문막'],
  '51150': ['교동', '포남', '입암', '내곡', '강문', '옥천', '성산'],
  // 전북 (52xxx 국토부 API 코드)
  '52111': ['효자', '삼천', '서신', '평화', '중화산', '서노송'],
  '52113': ['인후', '진북', '금암', '전미', '덕진', '여의', '팔복'],
  '52130': ['수송', '나운', '미장', '조촌', '소룡', '경암'],
  '52140': ['영등', '모현', '어양', '신동', '마동', '부송'],
  // 제주
  '50110': ['연동', '노형', '이도', '아라', '오라', '삼양', '화북', '삼도', '일도'],
  '50130': ['중문', '서귀', '대정', '남원', '표선', '성산', '안덕'],
};

/**
 * 복합 구/군 이름 파싱
 * "수원시영통구" → { parentCity: "수원", district: "영통구", districtShort: "영통" }
 * "의정부시" → { parentCity: null, district: "의정부시", districtShort: "의정부" }
 */
function parseDistrictName(name) {
  // 패턴1: "수원시영통구", "성남시분당구", "창원시마산합포구"
  const compoundMatch = name.match(/^(.+?)시(.+?[구군])$/);
  if (compoundMatch) {
    const parentCity = compoundMatch[1];
    const district = compoundMatch[2];
    const districtShort = district.replace(/(구|군)$/, '');
    return { parentCity, district, districtShort };
  }

  // 패턴2: "의정부시", "화성시", "기장군", "세종시"
  const simpleMatch = name.match(/^(.+?)(시|군|구)$/);
  if (simpleMatch) {
    return {
      parentCity: null,
      district: name,
      districtShort: simpleMatch[1],
    };
  }

  // 매칭 실패 시 원본 반환
  return { parentCity: null, district: name, districtShort: name };
}

/**
 * 지역 코드 엔트리의 별칭(aliases) 생성
 */
function generateAliases(cityFull, cityShort, parsed, code) {
  const { parentCity, district, districtShort } = parsed;
  const aliases = new Set();

  // 기본: 구/군 약칭 ("강남", "영통", "의정부")
  aliases.add(districtShort);

  // 풀네임 ("강남구", "영통구", "의정부시")
  aliases.add(district);

  if (parentCity) {
    // 복합: "수원영통", "수원 영통", "수원영통구"
    aliases.add(`${parentCity}${districtShort}`);
    aliases.add(`${parentCity}${district}`);
  } else {
    // 광역시 산하 구: "서울강남", "부산해운대"
    const metro = CITY_SHORT[cityFull];
    if (metro && metro !== districtShort) {
      aliases.add(`${metro}${districtShort}`);
      aliases.add(`${metro}${district}`);
    }
  }

  return [...aliases];
}

async function seed() {
  console.log('=== 지역코드 Seed 시작 ===');

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB 연결 완료');

  // JSON 파일 읽기
  const jsonPath = join(__dirname, '../data/nationwide-codes.json');
  const data = JSON.parse(readFileSync(jsonPath, 'utf-8'));

  const entries = [];

  for (const [cityFull, districts] of Object.entries(data)) {
    const cityShort = CITY_SHORT[cityFull] || cityFull;

    for (const [districtFull, code] of Object.entries(districts)) {
      const parsed = parseDistrictName(districtFull);

      // 상위 시 코드 (41110 수원시 등): parentCity를 자기 자신의 약칭으로 설정
      // → loadCache에서 "수원" 검색 시 하위 구 코드 (41111~41117)도 함께 반환
      if (PARENT_CITY_CODES[code]) {
        parsed.parentCity = parsed.districtShort; // "수원시" → parentCity: "수원"
      }

      // cityShort: 광역시는 도시약칭, 도는 parentCity 또는 districtShort
      const effectiveCityShort = parsed.parentCity || parsed.districtShort;

      const aliases = generateAliases(cityFull, cityShort, parsed, code);
      const dongAliases = DONG_ALIASES[code] || [];

      // 레거시 코드 별칭 추가 (42xxx → 51xxx 강원 등)
      // 이 코드의 레거시 버전이 있으면 aliases에 추가
      const legacyReverse = Object.entries(LEGACY_CODE_MAP)
        .filter(([, newCode]) => newCode === code)
        .map(([oldCode]) => oldCode);
      // 레거시 코드 자체도 별칭으로 (DB 검색용)

      entries.push({
        code,
        city: cityFull,
        cityShort: effectiveCityShort,
        district: parsed.district,
        districtShort: parsed.districtShort,
        parentCity: parsed.parentCity || null,
        aliases,
        dongAliases,
        legacyCodes: legacyReverse, // 추가 메타 (seed 검증용)
        isActive: true,
      });
    }
  }

  // 레거시 코드를 별도 엔트리로 추가 (42xxx 강원 코드 → 실거래가 API 호환)
  const legacyEntries = [];
  for (const [oldCode, newCode] of Object.entries(LEGACY_CODE_MAP)) {
    const primary = entries.find(e => e.code === newCode);
    if (primary) {
      legacyEntries.push({
        code: oldCode,
        city: primary.city,
        cityShort: primary.cityShort,
        district: primary.district,
        districtShort: primary.districtShort,
        parentCity: primary.parentCity,
        aliases: [`레거시_${primary.districtShort}`], // 직접 검색 방지, 코드로만 매칭
        dongAliases: primary.dongAliases,
        isActive: true,
      });
    }
  }

  const totalEntries = [...entries, ...legacyEntries];

  // legacyCodes 필드 제거 (mongoose 스키마에 없음)
  for (const entry of totalEntries) {
    delete entry.legacyCodes;
  }

  console.log(`주요 코드: ${entries.length}개, 레거시 호환: ${legacyEntries.length}개`);
  console.log(`총 ${totalEntries.length}개 지역코드 준비 완료`);

  // 기존 데이터 삭제 후 삽입
  await RegionCode.deleteMany({});
  console.log('기존 데이터 삭제 완료');

  await RegionCode.insertMany(totalEntries);
  console.log(`${totalEntries.length}개 지역코드 삽입 완료`);

  // 검증: 주요 검색어 테스트
  await RegionCode.loadCache();

  const testQueries = [
    '강남', '서울강남', '수원', '수원영통', '영통', '천안', '불당',
    '분당', '화성', '동탄', '해운대', '판교', '용인수지', '매탄',
    '춘천', '강릉', '원주', '군위', '창원', '전주', '청주', '일산',
    '마포', '성수', '잠실', '여의도', '마곡', '별내', '미사', '위례',
    '운정', '검단', '송도', '동백', '세종',
  ];

  console.log('\n=== 검색 테스트 ===');
  for (const q of testQueries) {
    const codes = RegionCode.findCodes(q);
    console.log(`  "${q}" → ${codes ? codes.join(', ') : 'null'}`);
  }

  // 커버리지 통계
  const allRegions = RegionCode.getAllRegions();
  const activeCount = allRegions.length;
  const cityGroups = {};
  for (const r of allRegions) {
    if (!cityGroups[r.city]) cityGroups[r.city] = 0;
    cityGroups[r.city]++;
  }
  console.log('\n=== 시도별 통계 ===');
  for (const [city, count] of Object.entries(cityGroups)) {
    console.log(`  ${city}: ${count}개`);
  }
  console.log(`  총계: ${activeCount}개`);

  await mongoose.disconnect();
  console.log('\n=== Seed 완료 ===');
}

seed().catch((err) => {
  console.error('Seed 오류:', err);
  process.exit(1);
});
