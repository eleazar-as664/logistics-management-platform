const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export type Role = 'ADMIN' | 'COORDINATOR' | 'DRIVER';
export type DeliveryStatus =
  'PENDING' | 'ASSIGNED' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED' | 'CANCELLED';

export interface Me {
  id: string;
  fullName: string;
  role: Role;
  branches: Array<{ id: string; code: string; name: string }>;
}

export interface Delivery {
  id: string;
  trackingCode: string;
  originBranchId: string;
  status: DeliveryStatus;
  version: number;
  recipientName: string;
  destinationAddress: string;
  promisedAt: string;
  activeDriverId: string | null;
}

export interface Driver {
  id: string;
  fullName: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  token?: string;
  method?: 'GET' | 'POST';
  body?: unknown;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const data: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const message = (data as { message?: string | string[] } | undefined)?.message;
    throw new ApiError(
      response.status,
      Array.isArray(message) ? message.join(', ') : (message ?? response.statusText),
    );
  }
  return data as T;
}
