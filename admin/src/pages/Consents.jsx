import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControlLabel,
  Switch,
  MenuItem,
  CircularProgress,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { consentAPI } from '../services/api';

function Consents() {
  const [consents, setConsents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [currentConsent, setCurrentConsent] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    type: 'terms',
    required: false,
    version: '1.0',
    order: 0,
    active: true,
  });

  useEffect(() => {
    fetchConsents();
  }, []);

  const fetchConsents = async () => {
    try {
      setLoading(true);
      const response = await consentAPI.getConsents();
      setConsents(response.data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (consent = null) => {
    if (consent) {
      setCurrentConsent(consent);
      setFormData({
        title: consent.title,
        content: consent.content,
        type: consent.type,
        required: consent.required,
        version: consent.version,
        order: consent.order,
        active: consent.active,
      });
    } else {
      setCurrentConsent(null);
      setFormData({
        title: '',
        content: '',
        type: 'terms',
        required: false,
        version: '1.0',
        order: 0,
        active: true,
      });
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setCurrentConsent(null);
  };

  const handleSubmit = async () => {
    try {
      if (currentConsent) {
        await consentAPI.updateConsent(currentConsent._id, formData);
      } else {
        await consentAPI.createConsent(formData);
      }
      fetchConsents();
      handleCloseDialog();
    } catch (err) {
      alert('저장에 실패했습니다.');
      console.error(err);
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`"${title}" 동의서를 삭제하시겠습니까?`)) {
      return;
    }

    try {
      await consentAPI.deleteConsent(id);
      fetchConsents();
    } catch (err) {
      alert('삭제에 실패했습니다.');
      console.error(err);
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
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h4">동의서 관리</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          동의서 추가
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>제목</TableCell>
              <TableCell>유형</TableCell>
              <TableCell>버전</TableCell>
              <TableCell>필수 여부</TableCell>
              <TableCell>활성화</TableCell>
              <TableCell>순서</TableCell>
              <TableCell align="right">작업</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {consents.map((consent) => (
              <TableRow key={consent._id}>
                <TableCell>{consent.title}</TableCell>
                <TableCell>
                  <Chip label={consent.type} size="small" />
                </TableCell>
                <TableCell>{consent.version}</TableCell>
                <TableCell>
                  <Chip
                    label={consent.required ? '필수' : '선택'}
                    color={consent.required ? 'error' : 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  <Chip
                    label={consent.active ? '활성' : '비활성'}
                    color={consent.active ? 'success' : 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell>{consent.order}</TableCell>
                <TableCell align="right">
                  <IconButton
                    size="small"
                    color="primary"
                    onClick={() => handleOpenDialog(consent)}
                  >
                    <EditIcon />
                  </IconButton>
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() => handleDelete(consent._id, consent.title)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* 동의서 편집 다이얼로그 */}
      <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {currentConsent ? '동의서 수정' : '동의서 추가'}
        </DialogTitle>
        <DialogContent>
          <TextField
            margin="normal"
            fullWidth
            label="제목"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />
          <TextField
            margin="normal"
            fullWidth
            select
            label="유형"
            value={formData.type}
            onChange={(e) => setFormData({ ...formData, type: e.target.value })}
          >
            <MenuItem value="terms">이용약관</MenuItem>
            <MenuItem value="privacy">개인정보 처리방침</MenuItem>
            <MenuItem value="marketing">마케팅 수신 동의</MenuItem>
            <MenuItem value="push">푸시 알림 동의</MenuItem>
          </TextField>
          <TextField
            margin="normal"
            fullWidth
            multiline
            rows={10}
            label="내용 (HTML)"
            value={formData.content}
            onChange={(e) => setFormData({ ...formData, content: e.target.value })}
          />
          <Box display="flex" gap={2} mt={2}>
            <TextField
              label="버전"
              value={formData.version}
              onChange={(e) => setFormData({ ...formData, version: e.target.value })}
              sx={{ flex: 1 }}
            />
            <TextField
              label="순서"
              type="number"
              value={formData.order}
              onChange={(e) =>
                setFormData({ ...formData, order: parseInt(e.target.value) })
              }
              sx={{ flex: 1 }}
            />
          </Box>
          <Box mt={2}>
            <FormControlLabel
              control={
                <Switch
                  checked={formData.required}
                  onChange={(e) =>
                    setFormData({ ...formData, required: e.target.checked })
                  }
                />
              }
              label="필수 동의"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={formData.active}
                  onChange={(e) =>
                    setFormData({ ...formData, active: e.target.checked })
                  }
                />
              }
              label="활성화"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>취소</Button>
          <Button onClick={handleSubmit} variant="contained">
            저장
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default Consents;
