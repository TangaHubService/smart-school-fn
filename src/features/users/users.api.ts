import { apiRequest } from '../../api/client';

export interface UserListItem {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  sex: string | null;
  hasDisability: boolean;
  disabilityType: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  tenant: {
    id: string;
    name: string;
    code: string;
  } | null;
  roles: string[];
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ListUsersResponse {
  items: UserListItem[];
  metrics: {
    total: number;
    superAdmins: number;
    schoolAdmins: number;
    teachers: number;
    students: number;
    parents: number;
    learners: number;
    others: number;
  };
  pagination: PaginationMeta;
}

export async function listUsersApi(
  accessToken: string,
  params?: {
    search?: string;
    role?: string;
    tenantId?: string;
    status?: 'active' | 'inactive' | 'all';
    page?: number;
    pageSize?: number;
    sortBy?: 'name' | 'email' | 'status' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
  }
): Promise<ListUsersResponse> {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.role && params.role !== 'ALL') query.set('role', params.role);
  if (params?.tenantId && params.tenantId !== 'ALL') query.set('tenantId', params.tenantId);
  if (params?.status && params.status !== 'all') query.set('status', params.status);
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.sortBy) query.set('sortBy', params.sortBy);
  if (params?.sortOrder) query.set('sortOrder', params.sortOrder);

  const queryString = query.toString();
  const path = queryString ? `/users?${queryString}` : '/users';

  return apiRequest<ListUsersResponse>(path, {
    method: 'GET',
    accessToken,
  });
}

export async function updateUserStatusApi(
  accessToken: string,
  userId: string,
  status: 'ACTIVE' | 'INACTIVE'
): Promise<{ id: string; status: string }> {
  return apiRequest<{ id: string; status: string }>(`/users/${userId}/status`, {
    method: 'PATCH',
    accessToken,
    body: { status },
  });
}

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  sex: string | null;
  hasDisability: boolean;
  disabilityType: string | null;
}

export async function getMyProfileApi(accessToken: string): Promise<UserProfile> {
  return apiRequest<UserProfile>('/me', { accessToken });
}

export async function updateMyProfileApi(
  accessToken: string,
  body: Partial<Pick<UserProfile, 'firstName' | 'lastName' | 'phone' | 'sex' | 'hasDisability' | 'disabilityType'>>
): Promise<UserProfile> {
  return apiRequest<UserProfile>('/me', { method: 'PATCH', accessToken, body });
}

export async function fetchAllUsers(
  accessToken: string,
  params?: {
    search?: string;
    role?: string;
    tenantId?: string;
    status?: 'active' | 'inactive' | 'all';
  }
): Promise<UserListItem[]> {
  const allUsers: UserListItem[] = [];
  let page = 1;
  const pageSize = 100;
  let hasMore = true;

  while (hasMore) {
    const response = await listUsersApi(accessToken, {
      ...params,
      page,
      pageSize,
    });
    allUsers.push(...response.items);
    hasMore = response.pagination.page < response.pagination.totalPages;
    page++;
  }

  return allUsers;
}

export async function exportUsersApi(
  accessToken: string,
  params?: {
    search?: string;
    role?: string;
    tenantId?: string;
    status?: 'active' | 'inactive' | 'all';
  }
): Promise<{ fileName: string; rowCount: number; csv: string }> {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.role && params.role !== 'ALL') query.set('role', params.role);
  if (params?.tenantId && params.tenantId !== 'ALL') query.set('tenantId', params.tenantId);
  if (params?.status && params.status !== 'all') query.set('status', params.status);

  const queryString = query.toString();
  const path = queryString ? `/users/export?${queryString}` : '/users/export';

  return apiRequest<{ fileName: string; rowCount: number; csv: string }>(path, {
    method: 'GET',
    accessToken,
  });
}
