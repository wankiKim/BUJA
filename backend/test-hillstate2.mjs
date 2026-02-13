import dotenv from 'dotenv';
dotenv.config();

import { getApartmentTrades } from './src/services/molitAPI.js';

console.log('=== 수원 힐스테이트 검색 ===\n');

const trades = await getApartmentTrades('수원', '힐스테이트', 6);

if (!trades.error && Array.isArray(trades)) {
  console.log(`총 ${trades.length}건\n`);
  
  const names = [...new Set(trades.map(t => t.name))].sort();
  
  console.log('힐스테이트 아파트:');
  names.forEach(name => {
    const count = trades.filter(t => t.name === name).length;
    const dong = trades.find(t => t.name === name)?.dong || '';
    console.log(`  - ${name} [${dong}] (${count}건)`);
  });
}

process.exit(0);
