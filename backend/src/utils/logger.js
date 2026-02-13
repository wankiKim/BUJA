import winston from 'winston';

const { combine, timestamp, printf, colorize, errors } = winston.format;

// 커스텀 로그 포맷
const logFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

// Logger 생성
const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    logFormat
  ),
  transports: [
    // 콘솔 출력
    new winston.transports.Console({
      format: combine(
        colorize(),
        logFormat
      ),
    }),
    // 파일 출력 (에러만)
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
    }),
    // 파일 출력 (전체)
    new winston.transports.File({
      filename: 'logs/combined.log',
    }),
  ],
});

export default logger;
