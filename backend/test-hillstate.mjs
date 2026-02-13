import dotenv from 'dotenv';
dotenv.config();

import { getApartmentTrades } from './src/services/molitAPI.js';

console.log('=== 호매실 관련 아파트 검색 ===\n');

const trades = await getApartmentTrades('수원', '호매실', 6);

if (trades.error) {
  console.log('오류:', trades.error);
} else {
  console.log(`총 ${trades.length}건\n`);
  
  const names = [...new Set(trades.map(t => t.name))].sort();
  
  names.filter(n => n.includes('힐스테이트')).forEach(name => {
    const count = trades.filter(t => t.name === name).length;
    const dong = trades.find(t => t.name === name)?.dong || '';
    console.log(`${name} [${dong}] (${count}건)`);
  });
}

process.exit(0);
