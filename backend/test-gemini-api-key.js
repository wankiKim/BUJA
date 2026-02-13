import dotenv from 'dotenv';
dotenv.config();

import axios from 'axios';

console.log('=== Gemini API 키 유효성 검사 ===\n');

const apiKey = process.env.GEMINI_API_KEY?.trim();

if (!apiKey) {
  console.log('❌ GEMINI_API_KEY가 설정되지 않았습니다');
  process.exit(1);
}

console.log(`API 키: ${apiKey.substring(0, 10)}...${apiKey.substring(apiKey.length - 5)}\n`);

// 1. 모델 목록 조회
console.log('1. 사용 가능한 모델 목록 조회...\n');

try {
  const response = await axios.get(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
  );

  console.log('✅ API 키 유효!\n');
  console.log('사용 가능한 모델:');

  const models = response.data.models || [];
  models.forEach(model => {
    if (model.name.includes('gemini')) {
      const supportedMethods = model.supportedGenerationMethods || [];
      if (supportedMethods.includes('generateContent')) {
        console.log(`  ✓ ${model.name.replace('models/', '')} - generateContent 지원`);
      } else {
        console.log(`  - ${model.name.replace('models/', '')} - generateContent 미지원`);
      }
    }
  });

  console.log('\n추천 모델:');
  const recommendedModels = models.filter(m =>
    m.supportedGenerationMethods?.includes('generateContent') &&
    m.name.includes('gemini')
  );

  if (recommendedModels.length > 0) {
    const bestModel = recommendedModels[0].name.replace('models/', '');
    console.log(`  → ${bestModel}`);

    // 2. 실제 테스트
    console.log('\n2. 실제 생성 테스트...\n');
    const testResponse = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/${recommendedModels[0].name}:generateContent?key=${apiKey}`,
      {
        contents: [{
          parts: [{
            text: '안녕하세요. 간단히 인사해주세요.'
          }]
        }]
      }
    );

    const text = testResponse.data.candidates[0].content.parts[0].text;
    console.log(`✅ 테스트 성공!`);
    console.log(`응답: ${text}\n`);
    console.log(`\n🎯 사용할 모델: ${bestModel}`);
  } else {
    console.log('⚠️  generateContent를 지원하는 Gemini 모델이 없습니다');
  }

} catch (error) {
  console.error('❌ API 오류:', error.response?.data || error.message);
  console.log('\n문제 해결 방법:');
  console.log('1. https://aistudio.google.com/app/apikey 에서 API 키를 다시 확인하세요');
  console.log('2. API 키가 활성화되어 있는지 확인하세요');
  console.log('3. 새로운 API 키를 생성해보세요');
}

process.exit(0);
