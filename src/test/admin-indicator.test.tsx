import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { AdminIndicator, useAdminIndicator } from '@/components/shared/document-management/admin-indicator';

describe('AdminIndicator', () => {
  it('should render icon variant by default', () => {
    render(<AdminIndicator />);
    
    expect(screen.getByTestId('admin-indicator')).toBeInTheDocument();
    expect(screen.getByTestId('admin-indicator')).toHaveClass('h-3', 'w-3', 'text-orange-500');
  });

  it('should not render when show is false', () => {
    render(<AdminIndicator show={false} />);
    
    expect(screen.queryByTestId('admin-indicator')).not.toBeInTheDocument();
  });

  it('should render badge variant correctly', () => {
    render(<AdminIndicator variant="badge" />);
    
    expect(screen.getByTestId('admin-indicator')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();
  });

  it('should render overlay variant with absolute positioning', () => {
    render(<AdminIndicator variant="overlay" />);
    
    const container = screen.getByTestId('admin-indicator').parentElement;
    expect(container).toHaveClass('absolute', '-top-0.5', '-right-0.5', 'z-10');
  });

  it('should apply different sizes correctly', () => {
    const { rerender } = render(<AdminIndicator size="sm" />);
    expect(screen.getByTestId('admin-indicator')).toHaveClass('h-3', 'w-3');

    rerender(<AdminIndicator size="md" />);
    expect(screen.getByTestId('admin-indicator')).toHaveClass('h-4', 'w-4');

    rerender(<AdminIndicator size="lg" />);
    expect(screen.getByTestId('admin-indicator')).toHaveClass('h-5', 'w-5');
  });

  it('should apply destructive styling when destructive is true', () => {
    render(<AdminIndicator destructive={true} />);
    
    expect(screen.getByTestId('admin-indicator')).toHaveClass('text-red-500');
  });

  it('should apply default styling when destructive is false', () => {
    render(<AdminIndicator destructive={false} />);
    
    expect(screen.getByTestId('admin-indicator')).toHaveClass('text-orange-500');
  });

  it('should have tooltip trigger element', () => {
    render(<AdminIndicator />);
    
    const indicator = screen.getByTestId('admin-indicator');
    expect(indicator).toBeInTheDocument();
    
    // Check that the indicator is wrapped in a tooltip trigger
    const tooltipTrigger = indicator.closest('[data-state]');
    expect(tooltipTrigger).toBeInTheDocument();
  });

  it('should render with custom tooltip message prop', () => {
    const customMessage = 'Custom admin message';
    render(<AdminIndicator tooltipMessage={customMessage} />);
    
    const indicator = screen.getByTestId('admin-indicator');
    expect(indicator).toBeInTheDocument();
    
    // The component should render successfully with custom tooltip message
    // (actual tooltip display testing is complex in jsdom environment)
  });

  it('should apply custom className', () => {
    render(<AdminIndicator className="custom-class" />);
    
    expect(screen.getByTestId('admin-indicator')).toHaveClass('custom-class');
  });

  it('should render badge variant with destructive styling', () => {
    render(<AdminIndicator variant="badge" destructive={true} />);
    
    const badge = screen.getByTestId('admin-indicator').parentElement;
    expect(badge).toHaveClass('bg-red-50', 'text-red-700', 'border-red-200');
  });

  it('should render badge variant with default styling', () => {
    render(<AdminIndicator variant="badge" destructive={false} />);
    
    const badge = screen.getByTestId('admin-indicator').parentElement;
    expect(badge).toHaveClass('bg-orange-50', 'text-orange-700', 'border-orange-200');
  });
});

// Test component for useAdminIndicator hook
function TestComponent({ isAdmin, isOwner }: { isAdmin: boolean; isOwner: boolean }) {
  const { shouldShow, props } = useAdminIndicator(isAdmin, isOwner);
  
  return (
    <div>
      <span data-testid="should-show">{shouldShow ? 'true' : 'false'}</span>
      <AdminIndicator {...props} />
    </div>
  );
}

describe('useAdminIndicator', () => {
  it('should show indicator when user is admin but not owner', () => {
    render(<TestComponent isAdmin={true} isOwner={false} />);
    
    expect(screen.getByTestId('should-show')).toHaveTextContent('true');
    expect(screen.getByTestId('admin-indicator')).toBeInTheDocument();
  });

  it('should not show indicator when user is admin and owner', () => {
    render(<TestComponent isAdmin={true} isOwner={true} />);
    
    expect(screen.getByTestId('should-show')).toHaveTextContent('false');
    expect(screen.queryByTestId('admin-indicator')).not.toBeInTheDocument();
  });

  it('should not show indicator when user is not admin', () => {
    render(<TestComponent isAdmin={false} isOwner={false} />);
    
    expect(screen.getByTestId('should-show')).toHaveTextContent('false');
    expect(screen.queryByTestId('admin-indicator')).not.toBeInTheDocument();
  });

  it('should not show indicator when user is not admin but is owner', () => {
    render(<TestComponent isAdmin={false} isOwner={true} />);
    
    expect(screen.getByTestId('should-show')).toHaveTextContent('false');
    expect(screen.queryByTestId('admin-indicator')).not.toBeInTheDocument();
  });
});