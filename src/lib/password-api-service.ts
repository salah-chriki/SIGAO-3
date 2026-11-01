'use client';

import { getApiBaseUrl } from './api-config';
import type {
  PasswordStatus,
  ChangePasswordRequest,
  ResetPasswordRequest,
  ForgotPasswordRequest,
  ResetPasswordWithTokenRequest,
  ApiResponse,
  ApiError,
} from '../models/password';

/**
 * Centralized Password API Service
 * Handles all password-related API operations with proper TypeScript typing
 * and consistent error handling
 */
export class PasswordApiService {
  private apiUrl: string;

  constructor() {
    this.apiUrl = getApiBaseUrl();
  }

  /**
   * Get authorization header with current token
   */
  private getAuthHeaders(token?: string): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  /**
   * Handle API response and extract data or throw error
   */
  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorMessage = `Request failed with status ${response.status}`;
      let apiError: ApiError = { message: errorMessage };

      try {
        const errorData = await response.json();
        apiError = {
          message: errorData.message || errorMessage,
          errors: errorData.errors,
          title: errorData.title,
        };
      } catch {
        // If we can't parse the error response, use the status text
        apiError.message = response.statusText || errorMessage;
      }

      const error = new Error(apiError.message);
      (error as any).apiError = apiError;
      (error as any).status = response.status;
      throw error;
    }

    // Handle cases where the response body might be empty
    const text = await response.text();
    if (!text) return {} as T;

    // Parse the response
    const data = JSON.parse(text);

    // Check if the response contains an error message even with successful status
    if (data && typeof data === 'object' && data.message) {
      const message = data.message.toLowerCase();
      // Check for common password-related error messages
      if (
        message.includes('current password is incorrect') ||
        message.includes('mot de passe actuel est incorrect') ||
        message.includes('password is incorrect') ||
        message.includes('mot de passe incorrect') ||
        message.includes('new password must be different') ||
        message.includes('le nouveau mot de passe doit être différent') ||
        message.includes('nouveau mot de passe doit être différent')
      ) {
        const error = new Error(data.message);
        (error as any).apiError = { message: data.message };
        (error as any).status = 400; // Treat as validation error
        throw error;
      }
    }

    return data;
  }

  /**
   * Get current user's password status
   * GET /api/auth/password-status
   */
  async getPasswordStatus(token: string): Promise<PasswordStatus> {
    const response = await fetch(`${this.apiUrl}/auth/password-status`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
      cache: 'no-store',
    });

    return this.handleResponse<PasswordStatus>(response);
  }

  /**
   * Change current user's password
   * POST /api/auth/change-password
   */
  async changePassword(data: ChangePasswordRequest, token: string): Promise<ApiResponse> {
    const response = await fetch(`${this.apiUrl}/auth/change-password`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(data),
    });

    return this.handleResponse<ApiResponse>(response);
  }

  /**
   * Admin reset user password
   * POST /api/auth/reset-password
   */
  async resetUserPassword(data: ResetPasswordRequest, token: string): Promise<ApiResponse> {
    const response = await fetch(`${this.apiUrl}/auth/reset-password`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(data),
    });

    return this.handleResponse<ApiResponse>(response);
  }

  /**
   * Request password reset via email
   * POST /api/auth/forgot-password
   */
  async forgotPassword(data: ForgotPasswordRequest): Promise<ApiResponse> {
    const response = await fetch(`${this.apiUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(data),
    });

    return this.handleResponse<ApiResponse>(response);
  }

  /**
   * Reset password using email token
   * POST /api/auth/reset-password-with-token
   */
  async resetPasswordWithToken(data: ResetPasswordWithTokenRequest): Promise<ApiResponse> {
    const response = await fetch(`${this.apiUrl}/auth/reset-password-with-token`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(data),
    });

    return this.handleResponse<ApiResponse>(response);
  }
}

// Export a singleton instance for use across the application
export const passwordApiService = new PasswordApiService();
