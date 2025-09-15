import { render, screen } from '@testing-library/react';
import { PasswordStrengthIndicator } from '@/components/auth/password-strength-indicator';
import { describe, it, expect } from 'vitest';

describe('PasswordStrengthIndicator', () => {
  it('renders correctly with empty password', () => {
    render(<PasswordStrengthIndicator password="" />);
    
    expect(screen.getByText('Force du mot de passe')).toBeInTheDocument();
    expect(screen.getByText('Au moins 8 caractères')).toBeInTheDocument();
    expect(screen.getByText('Au moins une lettre majuscule')).toBeInTheDocument();
    expect(screen.getByText('Au moins une lettre minuscule')).toBeInTheDocument();
    expect(screen.getByText('Au moins un chiffre')).toBeInTheDocument();
    expect(screen.getByText('Au moins un caractère spécial')).toBeInTheDocument();
  });

  it('shows correct strength for weak password', () => {
    render(<PasswordStrengthIndicator password="test" />);
    
    expect(screen.getByText('Faible')).toBeInTheDocument();
  });

  it('shows correct strength for medium password', () => {
    render(<PasswordStrengthIndicator password="Test123" />);
    
    expect(screen.getByText('Moyen')).toBeInTheDocument();
  });

  it('shows correct strength for strong password', () => {
    render(<PasswordStrengthIndicator password="Test123!" />);
    
    expect(screen.getByText('Fort')).toBeInTheDocument();
  });

  it('shows checkmarks for met requirements', () => {
    render(<PasswordStrengthIndicator password="Test123!" />);
    
    // All requirements should be met
    const checkmarks = screen.getAllByRole('img', { hidden: true });
    expect(checkmarks.length).toBe(5);
  });
});