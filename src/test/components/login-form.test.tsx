import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import LoginForm from '@/components/layout/login-form';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';

// Mock the useRouter hook
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn(),
}));

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: vi.fn(),
}));

// Mock window.location
const mockLocation = {
  assign: vi.fn(),
};

// @ts-ignore
delete window.location;
// @ts-ignore
window.location = mockLocation;

describe('LoginForm', () => {
  const mockLogin = vi.fn();
  const mockToast = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    
    // @ts-ignore
    useAuthStore.mockReturnValue({
      login: mockLogin,
      token: null,
    });
    
    // @ts-ignore
    useToast.mockReturnValue({
      toast: mockToast,
    });
  });

  it('renders the login form correctly', () => {
    render(<LoginForm />);
    
    expect(screen.getByText('SIGAO')).toBeInTheDocument();
    expect(screen.getByText('Système Informatique de Gestion d\'Appels d\'Offres')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Mot de passe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Se connecter/i })).toBeInTheDocument();
  });

  it('shows validation errors for empty fields', async () => {
    render(<LoginForm />);
    
    const submitButton = screen.getByRole('button', { name: /Se connecter/i });
    fireEvent.click(submitButton);
    
    await waitFor(() => {
      // Check that login was attempted
      expect(mockLogin).not.toHaveBeenCalled();
    });
  });

  it('handles successful login', async () => {
    mockLogin.mockResolvedValueOnce({ user: {}, token: 'test-token' });
    
    render(<LoginForm />);
    
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'test@example.com' },
    });
    
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));
    
    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
    });
  });

  it('handles login error with user-friendly message', async () => {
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

  it('handles network error with user-friendly message', async () => {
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
      expect(screen.getByText(/Impossible de se connecter au serveur/i)).toBeInTheDocument();
    });
    
    expect(mockToast).toHaveBeenCalledWith({
      variant: "destructive",
      title: "Échec de la connexion",
      description: "Impossible de se connecter au serveur. Veuillez vérifier votre connexion internet.",
      action: expect.any(Object),
    });
  });
});