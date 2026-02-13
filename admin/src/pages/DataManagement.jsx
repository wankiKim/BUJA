import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  CircularProgress,
  Alert,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
} from '@mui/material';
import {
  PlayArrow as PlayIcon,
  Storage as StorageIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { dataAPI, statsAPI } from '../services/api';
import { format } from 'date-fns';

function DataManagement() {
  const [tradeStats, setTradeStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const response = await dataAPI.getTradeStats();
      setTradeStats(response.data.data);
    } catch (err) {
      console.error('Trade stats error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCollect = async () => {
    setCollecting(true);
    try {
      const response = await dataAPI.collectTrades();
      setSnackbar({ open: true, message: response.data.message || '수집이 시작되었습니다.', severity: 'success' });
    } catch (err) {
      setSnackbar({
        open: true,
        message: err.response?.data?.message || '데이터 수집 시작에 실패했습니다.',
        severity: 'error',
      });
    } finally {
      setCollecting(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
          데이터 관리
        </Typography>
        <Typography variant="body2" color="textSecondary">
          실거래가 데이터 수집 및 현황
        </Typography>
      </Box>

      {/* 수집 액션 */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={2}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>수동 데이터 수집</Typography>
            <Typography variant="body2" color="text.secondary">
              국토교통부 API에서 최신 실거래 데이터를 수집합니다. (백그라운드 실행)
            </Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button
              variant="contained"
              startIcon={collecting ? <CircularProgress size={16} color="inherit" /> : <PlayIcon />}
              onClick={handleCollect}
              disabled={collecting}
            >
              {collecting ? '시작 중...' : '수집 시작'}
            </Button>
            <Button variant="outlined" startIcon={<RefreshIcon />} onClick={fetchStats}>
              새로고침
            </Button>
          </Box>
        </Box>
      </Paper>

      {/* 데이터 현황 */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, textAlign: 'center' }}>
            <StorageIcon sx={{ fontSize: 40, color: '#2196F3', mb: 1 }} />
            <Typography variant="body2" color="text.secondary">총 거래 건수</Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 1 }}>
              {tradeStats?.totalTrades?.toLocaleString() || 0}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">최신 거래일</Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, mt: 1 }}>
              {tradeStats?.latestTradeDate
                ? format(new Date(tradeStats.latestTradeDate), 'yyyy-MM-dd')
                : '-'}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">가장 오래된 거래일</Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, mt: 1 }}>
              {tradeStats?.oldestTradeDate
                ? format(new Date(tradeStats.oldestTradeDate), 'yyyy-MM-dd')
                : '-'}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* 지역별 거래 분포 */}
      {tradeStats?.tradesByRegion?.length > 0 && (
        <Paper sx={{ p: 3, mt: 3 }}>
          <Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
            지역별 거래 분포 (상위 10)
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>순위</TableCell>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>지역</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>거래 건수</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tradeStats.tradesByRegion.map((region, index) => (
                  <TableRow key={region._id} sx={{ '&:hover': { bgcolor: 'grey.50' } }}>
                    <TableCell>
                      <Chip
                        label={index + 1}
                        size="small"
                        color={index < 3 ? 'primary' : 'default'}
                        sx={{ minWidth: 32 }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{region._id || '미분류'}</TableCell>
                    <TableCell align="right">{region.count.toLocaleString()}건</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* 아파트별 거래 분포 */}
      {tradeStats?.tradesByApartment?.length > 0 && (
        <Paper sx={{ p: 3, mt: 3 }}>
          <Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
            아파트별 거래 건수 (상위 10)
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>순위</TableCell>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>아파트명</TableCell>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>지역</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>거래 건수</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tradeStats.tradesByApartment.map((apt, index) => (
                  <TableRow key={apt._id} sx={{ '&:hover': { bgcolor: 'grey.50' } }}>
                    <TableCell>
                      <Chip
                        label={index + 1}
                        size="small"
                        color={index < 3 ? 'primary' : 'default'}
                        sx={{ minWidth: 32 }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{apt._id}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{apt.region}</TableCell>
                    <TableCell align="right">{apt.count.toLocaleString()}건</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default DataManagement;
