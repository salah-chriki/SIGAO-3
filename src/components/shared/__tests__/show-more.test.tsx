import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ShowMoreButton, useShowMore } from '../show-more';

function List({ count, resetKey }: { count: number; resetKey?: string }) {
  const items = Array.from({ length: count }, (_, i) => i);
  const { visible, remaining, more } = useShowMore(items, 5, resetKey);
  return (
    <>
      <ul>
        {visible.map(i => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <ShowMoreButton remaining={remaining} onClick={more} />
    </>
  );
}

const rows = () => screen.getAllByRole('listitem').length;

describe('useShowMore', () => {
  it('shows the first items, says how many are left, and adds a step at a time', async () => {
    render(<List count={11} />);
    expect(rows()).toBe(5);
    await userEvent.click(screen.getByRole('button', { name: 'Afficher plus (6 restants)' }));
    expect(rows()).toBe(10);
    await userEvent.click(screen.getByRole('button', { name: 'Afficher plus (1 restant)' }));
    expect(rows()).toBe(11);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('starts again when the list is another one', async () => {
    const { rerender } = render(<List count={11} resetKey="a" />);
    await userEvent.click(screen.getByRole('button'));
    rerender(<List count={11} resetKey="b" />);
    expect(rows()).toBe(5);
  });
});
