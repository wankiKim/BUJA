import { useState, useEffect } from 'react';
import {
  Typography,
  Grid,
  Paper,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  Chip,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
} from '@mui/material';
import {
  People as PeopleIcon,
  Description as DescriptionIcon,
  Notifications as NotificationsIcon,
  TrendingUp as TrendingUpIcon,
  WorkspacePremium as PremiumIcon,
  Storage as StorageIcon,
  Search as SearchIcon,
  Star as StarIcon,
} from '@mui/icons-material';
import { statsAPI } from '../services/api';
import { format } from 'date-fns';

const StatCard = ({ title, value, icon, color }) => (
  <Paper
    sx={{
      p: 3,
      height: '100%',
      transition: 'transform 0.2s, box-shadow 0.2s',
      '&:hover': {
        transform: 'translateY(-4px)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
      },
    }}
  >
    <Box display="flex" justifyContent="space-between" alignItems="center">
      <Box>
        <Typography color="textSecondary" gutterBottom sx={{ fontSize: '0.875rem', fontWeight: 500 }}>
          {title}
        </Typography>
        <Typography variant="h4" sx={{ fontWeight: 700, mt: 1 }}>
          {value?.toLocaleString() || 0}
        </Typography>
      </Box>
      <Box
        sx={{
          background: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`,
          borderRadius: 3,
          p: 2,
          color: 'white',
          boxShadow: `0 4px 12px ${color}40`,
        }}
      >
        {icon}
      </Box>
    </Box>
  </Paper>
);

function Dashboard() {
  const [stats, setStats] = useState(null);
  const [subStats, setSubStats] = useState(null);
  const [tradeStats, setTradeStats] = useState(null);
  const [popularSearches, setPopularSearches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAllStats();
  }, []);

  const fetchAllStats = async () => {
    try {
      const [dashRes, subRes, tradeRes, searchRes] = await Promise.allSettled([
        statsAPI.getDashboard(),
        statsAPI.getSubscriptionStats(),
        statsAPI.getTradeDataStats(),
        statsAPI.getPopularSearches({ limit: 10, days: 7 }),
      ]);

      if (dashRes.status === 'fulfilled') setStats(dashRes.value.data.data);
      if (subRes.status === 'fulfilled') setSubStats(subRes.value.data.data);
      if (tradeRes.status === 'fulfilled') setTradeStats(tradeRes.value.data.data);
      if (searchRes.status === 'fulfilled') setPopularSearches(searchRes.value.data.data || []);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  const tiers = stats?.tiers || subStats?.tiers || { free: 0, gold: 0, vip: 0 };

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
          대시보드
        </Typography>
        <Typography variant="body2" color="textSecondary">
          부동산 AI 투자분석 시스템 관리
        </Typography>
      </Box>

      {/* 기본 통계 카드 */}
      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="전체 회원" value={stats?.users?.total || 0} icon={<PeopleIcon />} color="#2196F3" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="활성 회원" value={stats?.users?.active || 0} icon={<PeopleIcon />} color="#4CAF50" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="관심단지" value={stats?.watchlists || 0} icon={<TrendingUpIcon />} color="#9C27B0" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="푸시 발송" value={stats?.pushSent || 0} icon={<NotificationsIcon />} color="#FF9800" />
        </Grid>
      </Grid>

      {/* 구독 통계 + 데이터 수집 현황 */}
      <Grid container spacing={3} sx={{ mt: 1 }}>
        {/* 구독 등급 분포 */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, height: '100%' }}>
            <Box display="flex" alignItems="center" mb={2}>
              <PremiumIcon sx={{ mr: 1, color: '#FF9800' }} />
              <Typography variant="h6" sx={{ fontWeight: 600 }}>구독 등급 분포</Typography>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Chip label="무료" size="small" />
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{tiers.free}명</Typography>
              </Box>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Chip label="골드" color="warning" size="small" />
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{tiers.gold}명</Typography>
              </Box>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Chip label="VIP" color="error" size="small" />
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{tiers.vip}명</Typography>
              </Box>
            </Box>
          </Paper>
        </Grid>

        {/* 실거래 데이터 현황 */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, height: '100%' }}>
            <Box display="flex" alignItems="center" mb={2}>
              <StorageIcon sx={{ mr: 1, color: '#2196F3' }} />
              <Typography variant="h6" sx={{ fontWeight: 600 }}>실거래 데이터</Typography>
            </Box>
            {tradeStats ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Box>
                  <Typography variant="body2" color="text.secondary">총 거래 건수</Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>{tradeStats.totalTrades?.toLocaleString()}건</Typography>
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">최신 거래일</Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {tradeStats.latestTradeDate ? format(new Date(tradeStats.latestTradeDate), 'yyyy-MM-dd') : '-'}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">가장 오래된 거래일</Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {tradeStats.oldestTradeDate ? format(new Date(tradeStats.oldestTradeDate), 'yyyy-MM-dd') : '-'}
                  </Typography>
                </Box>
              </Box>
            ) : (
              <Typography color="text.secondary">데이터를 불러올 수 없습니다</Typography>
            )}
          </Paper>
        </Grid>

        {/* 인기 검색어 TOP 10 */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, height: '100%' }}>
            <Box display="flex" alignItems="center" mb={2}>
              <SearchIcon sx={{ mr: 1, color: '#9C27B0' }} />
              <Typography variant="h6" sx={{ fontWeight: 600 }}>인기 검색어 (7일)</Typography>
            </Box>
            {popularSearches.length > 0 ? (
              <List dense disablePadding>
                {popularSearches.slice(0, 10).map((item, index) => (
                  <ListItem key={index} disablePadding sx={{ py: 0.3 }}>
                    <ListItemIcon sx={{ minWidth: 32 }}>
                      <Box
                        sx={{
                          width: 22,
                          height: 22,
                          borderRadius: 1,
                          bgcolor: index < 3 ? 'primary.main' : 'grey.300',
                          color: index < 3 ? 'white' : 'text.primary',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        {index + 1}
                      </Box>
                    </ListItemIcon>
                    <ListItemText
                      primary={item.query || item._id}
                      primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                    />
                    <Typography variant="caption" color="text.secondary">{item.count}회</Typography>
                  </ListItem>
                ))}
              </List>
            ) : (
              <Typography color="text.secondary" variant="body2">검색 데이터가 없습니다</Typography>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* 최근 가입 회원 */}
      <Paper sx={{ p: 3, mt: 3 }}>
        <Typography variant="h6" gutterBottom sx={{ fontWeight: 600, mb: 3 }}>
          최근 가입 회원
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>이름</TableCell>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>이메일</TableCell>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>가입일</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {stats?.recentUsers?.length > 0 ? (
                stats.recentUsers.map((user, index) => (
                  <TableRow
                    key={user._id}
                    sx={{
                      '&:hover': { bgcolor: 'grey.50' },
                      borderLeft: index === 0 ? '3px solid' : 'none',
                      borderColor: 'primary.main',
                    }}
                  >
                    <TableCell sx={{ fontWeight: 500 }}>{user.name}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{user.email}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>
                      {format(new Date(user.createdAt), 'yyyy-MM-dd HH:mm')}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    최근 가입 회원이 없습니다.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Box>
  );
}

export default Dashboard;
