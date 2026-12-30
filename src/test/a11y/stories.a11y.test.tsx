/**
 * Runs axe (WCAG 2.1 A + AA) on every Storybook story, so a story that introduces a violation fails `npm test`.
 * Same rules as the Accessibility panel in Storybook (.storybook/preview.tsx).
 * jsdom does not compute colours, so `color-contrast` is checked in Storybook and on the Tokens page instead.
 */
/// <reference types="vite/client" />
import type { ComponentType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { composeStories, setProjectAnnotations } from '@storybook/react';
import axe from 'axe-core';
import * as previewAnnotations from '../../../.storybook/preview';
import { WCAG_TAGS } from '../../../.storybook/preview';

// the stories whose component keeps its view in the URL (Storybook gives them Next's router)
vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<object>()),
  ...(await import('@/test/url-search-params')),
}));

setProjectAnnotations(previewAnnotations);

async function violations(root: Element) {
  const result = await axe.run(root, {
    runOnly: { type: 'tag', values: WCAG_TAGS },
    rules: { 'color-contrast': { enabled: false } },
  });
  return result.violations.map(v => `${v.id}: ${v.help} (${v.nodes.map(n => n.target.join(' ')).join(', ')})`);
}

const storyModules = import.meta.glob('../../**/*.stories.tsx', { eager: true }) as Record<
  string,
  Parameters<typeof composeStories>[0]
>;

afterEach(cleanup);

describe.each(Object.entries(storyModules))('%s', (_file, module) => {
  const stories = Object.entries(composeStories(module)) as [string, ComponentType][];

  it.each(stories)('%s has no WCAG 2.1 AA violations', async (_name, Story) => {
    const { container } = render(<Story />);
    expect(await violations(container)).toEqual([]);
  });
});

describe('DecisionDialog when open', () => {
  it.each(['Validate', 'ReturnWithRequiredComment', 'ReserveWithContext'])(
    '%s has no WCAG 2.1 AA violations, including after a failed confirm',
    async name => {
      const storyModule = storyModules['../../components/ui/decision-dialog.stories.tsx'];
      const Story = (composeStories(storyModule) as unknown as Record<string, ComponentType>)[name];
      render(<Story />);
      fireEvent.click(screen.getAllByRole('button')[0]);
      const dialog = await screen.findByRole('dialog');
      expect(await violations(dialog)).toEqual([]);

      // Errors shown on the fields must stay accessible too
      const confirm = dialog.querySelector('button[type="submit"]') as HTMLButtonElement;
      fireEvent.click(confirm);
      expect(await violations(dialog)).toEqual([]);
    }
  );
});
