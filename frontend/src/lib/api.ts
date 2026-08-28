function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:8000';
    }
  }
  return 'https://sih-gzyr.onrender.com';
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
  preferred_language: string;
  is_verified: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export async function register(data: {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  role: string;
  preferred_language?: string;
  farm_name?: string;
  farm_location?: string;
  primary_produce?: string;
  company_name?: string;
  contact_person?: string;
  service_area?: string;
  business_type?: string;
  fleet_info?: string;
  vehicle_type?: string;
  vehicle_capacity_kg?: number;
  district?: string;
  state?: string;
  acreage?: number;
}): Promise<User> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Registration failed');
  }
  return res.json();
}

export function clearToken() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function setUser(user: User) {
  localStorage.setItem('user', JSON.stringify(user));
}

export function getUser(): User | null {
  if (typeof window === 'undefined') return null;
  const u = localStorage.getItem('user');
  return u ? JSON.parse(u) : null;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Request failed');
  }
  return res.json();
}

export async function login(email: string, password: string): Promise<User> {
  const baseUrl = getApiBaseUrl();
  const form = new URLSearchParams();
  form.append('username', email);
  form.append('password', password);
  const tokenRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  if (!tokenRes.ok) throw new Error('Invalid credentials');
  const tokenData: TokenResponse = await tokenRes.json();
  setToken(tokenData.access_token);
  const user = await apiFetch<User>('/api/auth/me');
  setUser(user);
  return user;
}

export const api = {
  me: () => apiFetch<User>('/api/auth/me'),
  setLanguage: (lang: string) =>
    apiFetch<{ preferred_language: string }>('/api/auth/me/lang', { method: 'PATCH', body: JSON.stringify({ preferred_language: lang }) }),
  listings: (params?: Record<string, string | number>) => {
    const q = params ? '?' + new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString() : '';
    return apiFetch<any[]>(`/api/farmers/listings/all${q}`);
  },
  listingDetail: (id: number) => apiFetch<any>(`/api/farmers/listings/${id}`),
  farmerProfile: (id: number) => apiFetch<any>(`/api/farmers/${id}/profile`),
  myListings: () => apiFetch<any[]>('/api/farmers/listings'),
  createListing: (data: object) => apiFetch<any>('/api/farmers/listings', { method: 'POST', body: JSON.stringify(data) }),
  updateListing: (id: number, data: object) => apiFetch<any>(`/api/farmers/listings/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteListing: (id: number) => apiFetch<any>(`/api/farmers/listings/${id}`, { method: 'DELETE' }),
  getFarm: () => apiFetch<any>('/api/farmers/farm'),
  prices: (crop?: string, city?: string) => {
    const p = new URLSearchParams();
    if (crop) p.set('crop', crop);
    if (city) p.set('city', city);
    return apiFetch<any[]>(`/api/markets/prices?${p.toString()}`);
  },
  marketSummary: (crop: string) => apiFetch<any[]>(`/api/markets/summary?crop=${encodeURIComponent(crop)}`),
  recommend: (listingId: number) => apiFetch<any>(`/api/recommendations/listing/${listingId}`),
  sellingStrategy: (data: object) =>
    apiFetch<any>('/api/v1/recommendations/selling-strategy', { method: 'POST', body: JSON.stringify(data) }),
  marketOpportunities: (data: object) =>
    apiFetch<any>('/api/v1/recommendations/market-opportunities', { method: 'POST', body: JSON.stringify(data) }),
  simulate: (data: object) =>
    apiFetch<any>('/api/v1/recommendations/simulate', { method: 'POST', body: JSON.stringify(data) }),
  analyze: (params: Record<string, string | number>) => {
    const q = new URLSearchParams(params as Record<string, string>).toString();
    return apiFetch<any>(`/api/recommendations/analyze?${q}`, { method: 'POST' });
  },
  createOrder: (data: object) => apiFetch<any>('/api/orders/', { method: 'POST', body: JSON.stringify(data) }),
  createFarmerDispatch: (data: { listing_id: number; quantity_kg: number; market_city: string; price_per_kg: number; logistics_cost_per_kg?: number }) =>
    apiFetch<any>('/api/orders/farmer-dispatch', { method: 'POST', body: JSON.stringify(data) }),
  myOrders: () => apiFetch<any[]>('/api/orders/my'),
  mySales: () => apiFetch<any[]>('/api/orders/sales'),
  procurements: () => apiFetch<any[]>('/api/procurement/requests'),
  opportunities: () => apiFetch<any[]>('/api/procurement/opportunities'),
  proposeSupply: (procurementId: number, data: { quantity_kg: number; price_per_kg?: number; listing_id?: number }) =>
    apiFetch<any>(`/api/procurement/requests/${procurementId}/propose-supply`, { method: 'POST', body: JSON.stringify(data) }),
  createProcurement: (data: object) => apiFetch<any>('/api/procurement/requests', { method: 'POST', body: JSON.stringify(data) }),
  aggregate: (id: number) => apiFetch<any>(`/api/procurement/requests/${id}/aggregate`, { method: 'POST' }),
  optimizeRoute: (aggId: number) => apiFetch<any>(`/api/procurement/aggregations/${aggId}/route`, { method: 'POST' }),
  adminStats: () => apiFetch<any>('/api/admin/stats'),
  adminRecommendations: () => apiFetch<any[]>('/api/admin/recommendations'),
  adminUsers: () => apiFetch<any[]>('/api/admin/users'),
  shipments: () => apiFetch<any[]>('/api/admin/shipments'),
  adminMl: () => apiFetch<{ models: any[]; disclaimer?: string }>('/api/admin/ml'),
  planRoute: (data: object) =>
    apiFetch<any>('/api/v1/logistics/plan', { method: 'POST', body: JSON.stringify(data) }),
  voice: (text: string, language: string) =>
    apiFetch<any>('/api/voice/interact', { method: 'POST', body: JSON.stringify({ text, language }) }),
  notifications: () =>
    apiFetch<{ unread: number; items: any[] }>('/api/notifications'),
  markNotificationRead: (id: number) =>
    apiFetch<any>(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    apiFetch<any>('/api/notifications/read-all', { method: 'POST' }),
  myAggregations: () => apiFetch<any[]>('/api/procurement/aggregations/mine'),
  acceptAggregationItem: (aggId: number, itemId: number) =>
    apiFetch<any>(`/api/procurement/aggregations/${aggId}/items/${itemId}/accept`, { method: 'POST' }),
  declineAggregationItem: (aggId: number, itemId: number) =>
    apiFetch<any>(`/api/procurement/aggregations/${aggId}/items/${itemId}/decline`, { method: 'POST' }),
  confirmAggregation: (aggId: number) =>
    apiFetch<any>(`/api/procurement/aggregations/${aggId}/confirm`, { method: 'POST' }),
  myShipments: () => apiFetch<any[]>('/api/shipments/mine'),
  updateShipmentStatus: (id: number, status: string) =>
    apiFetch<any>(`/api/shipments/${id}/status?new_status=${status}`, { method: 'PATCH' }),
  providers: (quantityKg?: number) => {
    const q = quantityKg != null ? `?quantity_kg=${quantityKg}` : '';
    return apiFetch<any[]>(`/api/procurement/providers${q}`);
  },
  selectProvider: (orderId: number, providerId: number) =>
    apiFetch<any>(`/api/procurement/orders/${orderId}/provider`, {
      method: 'POST',
      body: JSON.stringify({ provider_id: providerId }),
    }),
  cancelOrder: (orderId: number) =>
    apiFetch<any>(`/api/orders/${orderId}/cancel`, { method: 'POST' }),
  cancelAggregation: (aggId: number) =>
    apiFetch<any>(`/api/procurement/aggregations/${aggId}/cancel`, { method: 'POST' }),
  weatherHazards: (region?: string) => {
    const q = region ? `?region=${encodeURIComponent(region)}` : '';
    return apiFetch<any[]>(`/api/weather/hazards${q}`);
  },
  weatherRisk: (location?: string, crop?: string, harvestDays?: number) => {
    const p = new URLSearchParams();
    if (location) p.set('location', location);
    if (crop) p.set('crop', crop);
    if (harvestDays != null) p.set('harvest_days', String(harvestDays));
    return apiFetch<any>(`/api/weather/risk?${p.toString()}`);
  },
};
