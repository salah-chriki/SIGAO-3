import type { Preview } from '@storybook/nextjs-vite';
import '../src/app/globals.css';

/** Rules the app must meet: WCAG 2.1 A and AA. Shared with the axe check in src/test/a11y/stories.a11y.test.tsx. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const preview: Preview = {
  parameters: {
    layout: 'padded',
    // the components that keep their view in the URL use next/navigation
    nextjs: { appDirectory: true },
    controls: { expanded: true },
    a11y: {
      // The Accessibility panel runs axe on every story with the same rules as CI
      options: { runOnly: { type: 'tag', values: WCAG_TAGS } },
    },
  },
  decorators: [
    Story => (
      <div lang="fr" className="font-body bg-background text-foreground">
        <Story />
      </div>
    ),
  ],
};

export default preview;
