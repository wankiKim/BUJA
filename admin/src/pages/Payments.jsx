import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  CircularProgress,
  Chip,
  TextField,
  MenuItem,
  Grid,
} from '@mui/material';
import { paymentAPI } from '../services/api';
import { format } from 'date-fns';

const statusColors = {
  active: 'success',
  expired: 'default',
  cancelled: 'warning',
  refunded: 'error',
};

const statusLabels = {
  active: '활성',
  expired: '만료',
  cancelled: '취소',
  refunded: '환불',
};

function Payments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');

  useEffect(() => {
    fetchPayments();
  }, [page, statusFilter, platformFilter]);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const params = { page: page + 1, limit: 20 };
      if (statusFilter) params.status = statusFilter;
      if (platformFilter) params.platform = platformFilter;

      const response = await paymentAPI.getPayments(params);
      setPayments(response.data.data || []);
      setTotal(response.data.pagination?.total || 0);
    } catch (err) {
      console.error('Failed to fetch payments:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
        결제 관리
      </Typography>

      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <TextField
              select
              fullWidth
              size="small"
              label="상태"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
            >
              <MenuItem value="">전체</MenuItem>
              <MenuItem value="active">활성</MenuItem>
              <MenuItem value="expired">만료</MenuItem>
              <MenuItem value="cancelled">취소</MenuItem>
              <MenuItem value="refunded">환불</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              select
              fullWidth
              size="small"
              label="플랫폼"
              value={platformFilter}
              onChange={(e) => { setPlatformFilter(e.target.value); setPage(0); }}
            >
              <MenuItem value="">전체</MenuItem>
              <MenuItem value="apple">Apple</MenuItem>
              <MenuItem value="google">Google</MenuItem>
              <MenuItem value="admin">관리자</MenuItem>
            </TextField>
          </Grid>
        </Grid>
      </Paper>

      <Paper>
        {loading ? (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress />
          </Box>
        ) : payments.length === 0 ? (
          <Box p={4} textAlign="center">
            <Typography color="textSecondary">결제 내역이 없습니다.</Typography>
          </Box>
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>사용자</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>등급</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>금액</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>플랫폼</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>상태</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>만료일</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>결제일</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment._id} sx={{ '&:hover': { bgcolor: 'grey.50' } }}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {payment.userId?.name || '-'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {payment.userId?.email || '-'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={payment.tier === 'gold' ? '골드' : 'VIP'}
                          size="small"
                          color={payment.tier === 'vip' ? 'error' : 'warning'}
                        />
                      </TableCell>
                      <TableCell>
                        {payment.amount > 0 ? `${payment.amount?.toLocaleString()}원` : '무료'}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={payment.platform === 'apple' ? 'Apple' : payment.platform === 'google' ? 'Google' : '관리자'}
                          size="small"
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={statusLabels[payment.status] || payment.status}
                          size="small"
                          color={statusColors[payment.status] || 'default'}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {payment.expiresAt ? format(new Date(payment.expiresAt), 'yyyy-MM-dd') : '-'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {payment.createdAt ? format(new Date(payment.createdAt), 'yyyy-MM-dd HH:mm') : '-'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={total}
              page={page}
              onPageChange={(_, p) => setPage(p)}
              rowsPerPage={20}
              rowsPerPageOptions={[20]}
              labelRowsPerPage="페이지당"
            />
          </>
        )}
      </Paper>
    </Box>
  );
}

export default Payments;
