// 환경 변수 로드 (가장 먼저!)
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import connectDB from './config/database.js';
import initializeFirebase from './config/firebase.js';
import logger from './utils/logger.js';
import { startScheduler } from './services/scheduler.js';
import cronJobManager from './services/cronJobs.js';
import RegionCode from './models/RegionCode.js';
import AppConfig from './models/AppConfig.js';
import { sanitizeMiddleware } from './utils/sanitize.js';

// 라우트
import authRoutes from './routes/auth.js';
import analyzeRoutes from './routes/analyze.js';
import watchlistRoutes from './routes/watchlist.js';
import consentRoutes from './routes/consent.js';
import adminRoutes from './routes/admin.js';
import usersRoutes from './routes/users.js';
import subscriptionRoutes from './routes/subscription.js';
import searchRoutes from './routes/search.js';

// Express 앱 생성
const app = express();

// 데이터베이스 연결 및 캐시 초기화
const initDB = async () => {
  await connectDB();
  try {
    const aliasMap = await RegionCode.loadCache();
    logger.info(`[캐시] RegionCode 로드 완료: ${Object.keys(aliasMap || {}).length}개 별칭`);
  } catch (err) {
    logger.warn('[캐시] RegionCode 로드 실패 (seed 필요?):', err.message);
  }
  try {
    const configCache = await AppConfig.loadCache();
    logger.info(`[캐시] AppConfig 로드 완료: ${Object.keys(configCache || {}).length}개 설정`);
  } catch (err) {
    logger.warn('[캐시] AppConfig 로드 실패:', err.message);
  }
};
initDB();

// 데이터 수집 스케줄러 시작
if (process.env.ENABLE_SCHEDULER !== 'false') {
  startScheduler();
} else {
  logger.info('데이터 수집 스케줄러 비활성화됨 (ENABLE_SCHEDULER=false)');
}

// 크론잡 시작 (캐시 관리 및 데이터 업데이트)
if (process.env.ENABLE_CRON_JOBS !== 'false') {
  cronJobManager.start();
} else {
  logger.info('크론잡 비활성화됨 (ENABLE_CRON_JOBS=false)');
}

// Firebase 초기화 (선택적)
try {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL) {
    initializeFirebase();
  } else {
    logger.warn('Firebase credentials not configured - push notifications disabled');
  }
} catch (error) {
  logger.warn('Firebase initialization skipped:', error.message);
}

// Trust proxy 설정 (ngrok, reverse proxy 지원)
app.set('trust proxy', true);

// 카카오맵 HTML (브라우저 확인용, 앱은 flutter_map 사용)
app.get('/map', (req, res) => {
  const { lat, lng, name, region } = req.query;
  const jsKey = process.env.KAKAO_JS_KEY || '';
  const hasCoords = lat && lng;
  const safeName = (name || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
  const safeRegion = (region || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
  const safeQuery = `${safeRegion} ${safeName}`.trim();
  const regionHtml = safeRegion ? `<div class="region">${safeRegion}</div>` : '';

  let mapScript;
  if (hasCoords) {
    mapScript = `
      var coords = new kakao.maps.LatLng(${lat}, ${lng});
      var map = new kakao.maps.Map(container, { center: coords, level: 3 });
      new kakao.maps.Marker({ map: map, position: coords });
      new kakao.maps.CustomOverlay({
        content: '<div class="label"><div class="name">${safeName}</div>${regionHtml}</div>',
        map: map, position: coords, yAnchor: 2.0
      });
      map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
      map.addControl(new kakao.maps.MapTypeControl(), kakao.maps.ControlPosition.TOPRIGHT);
    `;
  } else {
    mapScript = `
      var map = new kakao.maps.Map(container, {
        center: new kakao.maps.LatLng(37.5665, 126.9780), level: 5
      });
      var ps = new kakao.maps.services.Places();
      ps.keywordSearch('${safeQuery}', function(data, status) {
        if (status === kakao.maps.services.Status.OK && data.length > 0) {
          var place = data[0];
          var coords = new kakao.maps.LatLng(place.y, place.x);
          map.setCenter(coords); map.setLevel(3);
          new kakao.maps.Marker({ map: map, position: coords });
          var dn = '${safeName}' || place.place_name;
          new kakao.maps.CustomOverlay({
            content: '<div class="label"><div class="name">' + dn + '</div>${regionHtml}</div>',
            map: map, position: coords, yAnchor: 2.0
          });
          map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
          map.addControl(new kakao.maps.MapTypeControl(), kakao.maps.ControlPosition.TOPRIGHT);
        }
      });
    `;
  }

  res.send(`<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%;overflow:hidden}
#map{width:100%;height:100%}
.label{position:relative;background:#fff;border:2px solid #3B82F6;border-radius:10px;padding:8px 14px;box-shadow:0 3px 12px rgba(0,0,0,0.2);white-space:nowrap;text-align:center}
.label .name{font-size:14px;font-weight:700;color:#1a1a2e}
.label .region{font-size:11px;font-weight:400;color:#666;margin-top:2px}
.label:after{content:'';position:absolute;bottom:-10px;left:50%;margin-left:-10px;border-width:10px 10px 0;border-style:solid;border-color:#3B82F6 transparent transparent}
</style>
</head><body>
<div id="map"></div>
<script>
function d(m){try{Debug.postMessage(m)}catch(e){console.log(m)}}
d('1-start');
</script>
<script src="https://dapi.kakao.com/v2/maps/sdk.js?appkey=${jsKey}&libraries=services&autoload=false"
  onload="d('2-sdk-loaded')" onerror="d('2-sdk-FAILED')"></script>
<script>
d('3-typeof-kakao=' + typeof kakao);
if(typeof kakao==='undefined'||!kakao.maps){d('FAIL-no-kakao');}
else {
  kakao.maps.load(function(){
    try{
      var container = document.getElementById('map');
      d('4-container='+container.offsetWidth+'x'+container.offsetHeight);
      ${mapScript}
      d('5-map-created');
    }catch(e){d('ERR:'+e.message);}
  });
}
</script>
</body></html>`);
});

// 미들웨어
app.use(helmet()); // 보안 헤더
app.use(compression()); // 응답 압축

// CORS 설정 (개발 환경에서는 localhost 모두 허용)
const corsOptions = {
  origin: (origin, callback) => {
    // 개발 환경에서는 localhost/127.0.0.1 모두 허용
    if (!origin ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1') ||
        (process.env.CORS_ORIGIN && process.env.CORS_ORIGIN.split(',').includes(origin))) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeMiddleware); // XSS 방어

// 로깅
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Rate Limiting (개발 환경에서는 비활성화)
if (process.env.NODE_ENV === 'production') {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15분
    max: 100, // 최대 100 요청
    message: '너무 많은 요청이 발생했습니다. 잠시 후 다시 시도해주세요.',
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/', limiter);
}

// 라우트 (v1 + 하위호환)
const routeMap = [
  ['/auth', authRoutes],
  ['/analyze', analyzeRoutes],
  ['/watchlist', watchlistRoutes],
  ['/consents', consentRoutes],
  ['/admin', adminRoutes],
  ['/users', usersRoutes],
  ['/subscription', subscriptionRoutes],
  ['/search', searchRoutes],
];

for (const [path, handler] of routeMap) {
  app.use(`/api/v1${path}`, handler);  // 버전 명시
  app.use(`/api${path}`, handler);     // 하위 호환
}

// 헬스 체크
app.get('/health', async (req, res) => {
  const mongoose = (await import('mongoose')).default;
  const dbState = mongoose.connection.readyState; // 0=disconnected, 1=connected, 2=connecting, 3=disconnecting
  const dbStatus = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

  res.json({
    success: dbState === 1,
    message: dbState === 1 ? 'Server is running' : 'Server running with DB issues',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptime: Math.floor(process.uptime()),
    database: dbStatus[dbState] || 'unknown',
    memory: {
      rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
      heap: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    },
  });
});

// 404 에러 핸들러
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API를 찾을 수 없습니다',
  });
});

// 전역 에러 핸들러
app.use((err, req, res, next) => {
  logger.error('Error:', err);

  const statusCode = err.statusCode || 500;
  const message = err.message || '서버 오류가 발생했습니다';

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// 서버 시작
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  logger.info(`==========================================================`);
  logger.info(`Server running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`API URL: http://localhost:${PORT}`);
  logger.info(`==========================================================`);
});

// 처리되지 않은 Promise 거부 처리
process.on('unhandledRejection', (err) => {
  logger.error('Unhandled Promise Rejection:', err);
});

// Graceful shutdown 처리
process.on('SIGTERM', () => {
  logger.info('SIGTERM 신호 수신, 서버 종료 중...');
  cronJobManager.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT 신호 수신, 서버 종료 중...');
  cronJobManager.stop();
  process.exit(0);
});

export default app;
