import { httpClient } from './httpClient.js';

export async function getAdminStats() {
  const response = await httpClient.get('/admin/dashboard/stats');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải thống kê hệ thống.');
  }
  return response.data.data;
}

export async function getAdminHealth() {
  const response = await httpClient.get('/admin/dashboard/health');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải trạng thái hệ thống.');
  }
  return response.data.data;
}

export async function getAdminUsers() {
  const response = await httpClient.get('/admin/dashboard/users');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải danh sách người dùng.');
  }
  return response.data.data;
}

/** Số liệu ứng viên theo từng ngày, cũ đến mới (admin_daily_metrics). */
export async function getAdminMetricsHistory() {
  const response = await httpClient.get('/admin/dashboard/metrics-history');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải lịch sử chỉ số.');
  }
  return response.data.data;
}

export async function getAdminJobs() {
  const response = await httpClient.get('/admin/dashboard/jobs');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải danh sách tin tuyển dụng.');
  }
  return response.data.data;
}

export async function getAdminAuditLogs() {
  const response = await httpClient.get('/admin/dashboard/audit-logs');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải nhật ký hệ thống.');
  }
  return response.data.data;
}

export async function approveJob(id) {
  const response = await httpClient.post(`/admin/dashboard/jobs/${id}/approve`);
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Duyệt tin tuyển dụng thất bại.');
  }
  return response.data.data;
}

export async function rejectJob(id, reason) {
  const response = await httpClient.post(`/admin/dashboard/jobs/${id}/reject`, null, {
    params: { reason }
  });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Từ chối tin tuyển dụng thất bại.');
  }
  return response.data.data;
}

export async function updateUserStatus(userId, status, reason = '') {
  const response = await httpClient.patch(`/admin/dashboard/users/${userId}/status`, { status, reason });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Cập nhật trạng thái người dùng thất bại.');
  }
  return response.data.data;
}

export async function deleteUserAccount(userId) {
  const response = await httpClient.delete(`/admin/dashboard/users/${userId}`);
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Xóa tài khoản người dùng thất bại.');
  }
  return response.data.data;
}

export async function getSystemConfigs() {
  const response = await httpClient.get('/admin/system-config');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải cấu hình hệ thống.');
  }
  return response.data.data || [];
}

export async function updateSystemConfig(key, value) {
  const response = await httpClient.patch(`/admin/system-config/${key}`, { value });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Cập nhật cấu hình thất bại.');
  }
  return response.data.data;
}

export async function getActiveFraudFlags() {
  const response = await httpClient.get('/admin/dashboard/fraud-flags');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải danh sách cờ gian lận.');
  }
  return response.data.data || [];
}

export async function resolveFraudFlag(flagId, resolution = 'RESOLVED') {
  const response = await httpClient.patch(`/admin/dashboard/fraud-flags/${flagId}/resolve`, null, {
    params: { resolution }
  });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Cập nhật fraud flag thất bại.');
  }
  return response.data.data;
}

export async function claimReview(itemType, itemId) {
  const response = await httpClient.post('/admin/reviews/claim', { itemType, itemId });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Nhận duyệt thất bại.');
  }
  return response.data.data;
}

export async function unclaimReview(itemType, itemId) {
  const response = await httpClient.post('/admin/reviews/unclaim', { itemType, itemId });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Nhả việc thất bại.');
  }
  return response.data.data;
}

export async function updateReviewNotes(itemType, itemId, notes) {
  const response = await httpClient.post('/admin/reviews/notes', { itemType, itemId, notes });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Cập nhật ghi chú thất bại.');
  }
  return response.data.data;
}



/* ── Đại sứ thương hiệu (ứng viên dùng fonlio miễn phí) ── */

export async function getAmbassadors() {
  const response = await httpClient.get('/admin/ambassadors');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải danh sách đại sứ.');
  }
  return response.data.data;
}

export async function grantAmbassador(email, note) {
  const response = await httpClient.post('/admin/ambassadors', { email, note });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Cấp quyền đại sứ thất bại.');
  }
  return response.data.data;
}

export async function revokeAmbassador(userId, reason) {
  const response = await httpClient.post(`/admin/ambassadors/${userId}/revoke`, { reason });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Gỡ quyền đại sứ thất bại.');
  }
  return response.data.data;
}

export async function getAdminFinance() {
  const response = await httpClient.get('/admin/dashboard/finance');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải số liệu tài chính.');
  }
  return response.data.data;
}

export async function getAdminAnalytics(days = 30) {
  const response = await httpClient.get('/admin/dashboard/analytics', { params: { days } });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải số liệu hành vi web.');
  }
  return response.data.data;
}

export async function addFinanceTestAccount({ email, userId }) {
  const response = await httpClient.post('/admin/dashboard/finance/test-accounts', { email, userId });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể thêm tài khoản test.');
  }
  return response.data.data;
}

export async function removeFinanceTestAccount(userId) {
  const response = await httpClient.delete(`/admin/dashboard/finance/test-accounts/${userId}`);
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể bỏ tài khoản test.');
  }
  return response.data.data;
}

/** Người dùng mới theo ngày trong khoảng [from, to] ('YYYY-MM-DD'); bỏ trống là 30 ngày gần nhất. */
export async function getAdminSignups(from, to) {
  const response = await httpClient.get('/admin/dashboard/signups', { params: { from, to } });
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải số người dùng mới.');
  }
  return response.data.data;
}

/** Số liệu cho tab Vận hành kỹ thuật: database, migration, pool kết nối, máy chủ, bảng dữ liệu. */
export async function getAdminSystem() {
  const response = await httpClient.get('/admin/dashboard/system');
  if (!response.data?.success) {
    throw new Error(response.data?.message || 'Không thể tải số liệu vận hành.');
  }
  return response.data.data;
}
