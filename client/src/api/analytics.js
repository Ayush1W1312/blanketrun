// API client for the analytics module (owner: M2). Read-only aggregates.
import { request } from './client';

const get = (url, params) => request({ method: 'GET', url, params }).then((r) => r.data);

export const analyticsApi = {
  overview: () => get('/analytics/overview'),
  categoryStock: () => get('/analytics/category-stock'),
  shelterDemand: () => get('/analytics/shelter-demand'),
  distributionTrend: (days = 30) => get('/analytics/distribution-trend', { days }),
  publicImpact: () => get('/public/impact'),
};
