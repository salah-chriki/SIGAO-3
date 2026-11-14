/**
 * Password-related TypeScript interfaces for API operations
 * These interfaces define the structure for password management endpoints
 */

import type { User } from './user';

// Password status response from GET /api/auth/password-status
export interface PasswordStatus {
  passwordLastChanged: string | null;
  daysUntilExpiration: number;
  isExpired: boolean;
  needsChange: boolean;
  warning: boolean;
}

// Change password request for POST /api/auth/change-password
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// Reset password request for POST /api/auth/reset-password (admin)
export interface ResetPasswordRequest {
  userId: string;
  newPassword: string;
}

// Forgot password request for POST /api/auth/forgot-password
export interface ForgotPasswordRequest {
  email: string;
}

// Reset with token request for POST /api/auth/reset-password-with-token
export interface ResetPasswordWithTokenRequest {
  token: string;
  newPassword: string;
}

// Standard API response wrapper
export interface ApiResponse<T = unknown> {
  message: string;
  data?: T;
}

// Error response structure for consistent error handling
export interface ApiError {
  message: string;
  errors?: Record<string, string[]>;
  title?: string;
}

// Password validation error details
export interface PasswordValidationError {
  field: string;
  message: string;
}

// Component prop interfaces for password-related components
export interface PasswordFormProps {
  onSubmit: (data: ChangePasswordRequest) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
  mode: 'change' | 'expired';
}

export interface PasswordStatusProps {
  status: PasswordStatus | null;
  loading: boolean;
  onRefresh: () => void;
}

export interface AdminResetFormProps {
  onSubmit: (data: ResetPasswordRequest) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
  users: User[];
  disabled?: boolean;
}
