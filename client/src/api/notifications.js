// API client for the notifications module (owner: M4).
import { request } from './client';

export const notificationsApi = {
  list: (params) => request({ method: 'GET', url: '/notifications', params }),
  unreadCount: () => request({ method: 'GET', url: '/notifications/unread-count' }).then((r) => r.data.count),
  markRead: (id) => request({ method: 'PATCH', url: `/notifications/${id}/read` }).then((r) => r.data),
  markAllRead: () => request({ method: 'PATCH', url: '/notifications/read-all' }).then((r) => r.data),
};
