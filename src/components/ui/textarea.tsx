import * as React from 'react';

import { cn } from '@/lib/utils';
import { fieldBase } from './field-styles';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<'textarea'>>(
  ({ className, ...props }, ref) => {
    return <textarea className={cn(fieldBase, 'flex min-h-20 py-2', className)} ref={ref} {...props} />;
  }
);
Textarea.displayName = 'Textarea';

export { Textarea };
