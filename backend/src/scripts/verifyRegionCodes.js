import https from 'https';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../../.env') });

const sidoCodes = ['11','26','27','28','29','30','31','36','41','43','44','45','46','47','48','50','51'];

function fetchSigungu(sidoCode) {
  return new Promise((resolve, reject) => {
    const url = `https://grpc-proxy-server-mkvo6j4wsq-du.a.run.app/v1/regcodes?regcode_pattern=${sidoCode}*00000&is_ignore_zero=true`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data).regcodes || []); }
        catch(e) { resolve([]); }
      });
    }).on('error', reject);
  });
}

async function verify() {
  console.log('=== 공식 API vs DB 커버리지 검증 ===\n');

  // 1. 공식 API 전국 코드 수집
  const apiCodes = new Map();
  for (const sido of sidoCodes) {
    const results = await fetchSigungu(sido);
    for (const r of results) {
      apiCodes.set(r.code.substring(0, 5), r.name);
    }
    await new Promise(r => setTimeout(r, 200));
  }
  console.log(`공식 API: ${apiCodes.size}개 시군구 코드`);

  // 2. DB 코드 수집
  await mongoose.connect(process.env.MONGODB_URI);
  const regionCodes = await mongoose.connection.db.collection('regioncodes').find({ isActive: true }).toArray();
  const dbCodes = new Set(regionCodes.map(r => r.code));
  console.log(`MongoDB: ${dbCodes.size}개 지역코드\n`);

  // 3. 누락 확인
  const missing = [];
  for (const [code, name] of apiCodes) {
    if (!dbCodes.has(code)) missing.push({ code, name });
  }

  if (missing.length === 0) {
    console.log('✅ 공식 API의 모든 시군구 코드가 DB에 존재합니다!');
  } else {
    console.log(`❌ DB에 없는 공식 코드: ${missing.length}개`);
    for (const m of missing) console.log(`  누락: ${m.code} ${m.name}`);
  }

  // 4. 레거시 코드 확인
  const apiCodeSet = new Set(apiCodes.keys());
  const extra = [...dbCodes].filter(c => !apiCodeSet.has(c));
  if (extra.length > 0) {
    console.log(`\n📌 DB에만 있는 레거시/호환 코드: ${extra.length}개`);
    for (const c of extra) {
      const entry = regionCodes.find(r => r.code === c);
      console.log(`  ${c} - ${entry ? entry.city + ' ' + entry.district : '?'}`);
    }
  }

  // 5. 동/읍 별칭 통계
  let totalDong = 0, codesWithDong = 0;
  for (const r of regionCodes) {
    if (r.dongAliases && r.dongAliases.length > 0) {
      codesWithDong++;
      totalDong += r.dongAliases.length;
    }
  }
  console.log(`\n📊 동/읍 별칭: ${codesWithDong}개 지역에 총 ${totalDong}개 등록`);

  // 6. 커버리지
  const coverage = ((apiCodes.size - missing.length) / apiCodes.size * 100).toFixed(1);
  console.log(`\n🎯 공식 코드 커버리지: ${coverage}% (${apiCodes.size - missing.length}/${apiCodes.size})`);

  await mongoose.disconnect();
}

verify().catch(console.error);
