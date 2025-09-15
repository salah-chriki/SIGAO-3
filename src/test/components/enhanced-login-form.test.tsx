/**
 * Tests for enhanced login form with improved error handling
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginForm from '@/components/layout/login-form';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn(),
}));

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: vi.fn(),
}));

// Mock router
const mockRouterPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockRouterPush,
  }),
}));

describe('Enhanced LoginForm', () => {
  const mockLogin = vi.fn();
  const mockToast = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Setup mocks
    (useAuthStore as any).mockReturnValue({
      login: mockLogin,
      token: null,
    });
    
    (useToast as any).mockReturnValue({
      toast: mockToast,
    });
  });

  it('displays user-friendly error message for network errors', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Failed to fetch'));
    
    render(<LoginForm />);
    
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'test@example.com' },
    });
    
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Problème de connexion réseau/i)).toBeInTheDocument();
    });
    
    expect(mockToast).toHaveBeenCalledWith({
      variant: "destructive",
      title: "Échec de la connexion",
      description: "Problème de connexion réseau. Vérifiez votre connexion internet et réessayez.",
      action: expect.any(Object),
    });
  });

  it('displays user-friendly error message for invalid credentials', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Invalid credentials'));
    
    render(<LoginForm />);
    
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'test@example.com' },
    });
    
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'wrongpassword' },
    });
    
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Email ou mot de passe incorrect/i)).toBeInTheDocument();
    });
    
    expect(mockToast).toHaveBeenCalledWith({
      variant: "destructive",
      title: "Échec de la connexion",
      description: "Email ou mot de passe incorrect. Veuillez vérifier vos identifiants.",
      action: expect.any(Object),
    });
  });

  it('displays user-friendly error message for server errors', async () => {
    mockLogin.mockRejectedValueOnce(new Error('500 Internal Server Error'));
    
    render(<LoginForm />);
    
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'test@example.com' },
    });
    
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Erreur serveur temporaire/i)).toBeInTheDocument();
    });
    
    expect(mockToast).toHaveBeenCalledWith({
      variant: "destructive",
      title: "Échec de la connexion",
      description: "Erreur serveur temporaire. Veuillez réessayer dans quelques instants.",
      action: expect.any(Object),
    });
  });

  it('displays generic error message for unknown errors', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Some unknown error'));
    
    render(<LoginForm />);
    
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'test@example.com' },
    });
    
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Some unknown error/i)).toBeInTheDocument();
    });
    
    expect(mockToast).toHaveBeenCalledWith({
      variant: "destructive",
      title: "Échec de la connexion",
      description: "Some unknown error",
      action: expect.any(Object),
    });
  });

  it('shows appropriate alert title for login errors', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Invalid credentials'));
    
    render(<LoginForm />);
    
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'test@example.com' },
    });
    
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'wrongpassword' },
    });
    
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Échec de la connexion/i)).toBeInTheDocument();
    });
  });
});