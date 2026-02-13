#!/bin/bash

echo "=== 전국 데이터 수집 진행 상황 ==="
echo ""

# 프로세스 확인
if ps -p 53955 > /dev/null 2>&1; then
  echo "✅ 수집 프로세스 실행 중 (PID: 53955)"
else
  echo "❌ 수집 프로세스 종료됨"
fi

echo ""
echo "=== 최근 로그 (마지막 20줄) ==="
tail -20 /tmp/buja-collection.log

echo ""
echo "=== DB 통계 ==="
mongo buja --quiet --eval "db.trades.count()" 2>/dev/null || echo "MongoDB 연결 필요"

