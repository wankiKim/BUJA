#!/bin/bash
# MongoDB 백업 스크립트
# 사용법: ./backup-mongo.sh [backup_dir]
# cron 예시: 0 3 * * * /path/to/backup-mongo.sh /backups/mongo

set -e

BACKUP_DIR="${1:-/backups/mongo}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="buja_backup_${TIMESTAMP}"
MONGO_URI="${MONGODB_URI:-mongodb://localhost:27017/buja}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

echo "[$(date)] MongoDB 백업 시작: ${BACKUP_NAME}"

# 백업 디렉토리 생성
mkdir -p "${BACKUP_DIR}"

# mongodump 실행
if command -v mongodump &> /dev/null; then
  mongodump --uri="${MONGO_URI}" --out="${BACKUP_DIR}/${BACKUP_NAME}" --gzip
elif docker ps --format '{{.Names}}' | grep -q buja-mongo; then
  # Docker 환경에서 mongodump 실행
  docker exec buja-mongo mongodump --db=buja --out="/tmp/${BACKUP_NAME}" --gzip
  docker cp "buja-mongo:/tmp/${BACKUP_NAME}" "${BACKUP_DIR}/${BACKUP_NAME}"
  docker exec buja-mongo rm -rf "/tmp/${BACKUP_NAME}"
else
  echo "[ERROR] mongodump 명령어를 찾을 수 없고, Docker 컨테이너도 없습니다."
  exit 1
fi

# 압축
cd "${BACKUP_DIR}"
tar -czf "${BACKUP_NAME}.tar.gz" "${BACKUP_NAME}"
rm -rf "${BACKUP_NAME}"

# 오래된 백업 삭제
find "${BACKUP_DIR}" -name "buja_backup_*.tar.gz" -type f -mtime +"${RETENTION_DAYS}" -delete

BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_NAME}.tar.gz" | cut -f1)
echo "[$(date)] 백업 완료: ${BACKUP_NAME}.tar.gz (${BACKUP_SIZE})"
echo "[$(date)] ${RETENTION_DAYS}일 이전 백업 정리 완료"
