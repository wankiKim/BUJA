import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenerativeAI } from '@google/generative-ai';

console.log('=== Gemini API 모델 목록 확인 ===\n');

const apiKey = process.env.GEMINI_API_KEY?.trim();

if (!apiKey) {
  console.log('❌ GEMINI_API_KEY가 설정되지 않았습니다');
  process.exit(1);
}

console.log(`✓ API 키 확인: ${apiKey.substring(0, 10)}...${apiKey.substring(apiKey.length - 5)}\n`);

const genAI = new GoogleGenerativeAI(apiKey);

console.log('사용 가능한 모델 테스트 중...\n');

const modelsToTest = [
  'gemini-pro',
  'gemini-1.5-pro',
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
  'gemini-2.0-flash-exp',
  'models/gemini-pro',
  'models/gemini-1.5-pro',
  'models/gemini-1.5-flash',
];

for (const modelName of modelsToTest) {
  try {
    console.log(`테스트 중: ${modelName}`);
    const model = genAI.getGenerativeModel({ model: modelName });
    const result = await model.generateContent('안녕하세요');
    const text = result.response.text();
    console.log(`✅ ${modelName} - 성공!`);
    console.log(`   응답: ${text.substring(0, 50)}...\n`);
    break; // 성공하면 종료
  } catch (error) {
    console.log(`❌ ${modelName} - 실패: ${error.message}\n`);
  }
}

process.exit(0);
