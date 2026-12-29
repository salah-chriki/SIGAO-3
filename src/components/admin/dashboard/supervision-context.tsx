'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { usePendingActionInput, type PendingActionInput } from '@/hooks/use-pending-action-input';
import { getAllPendingTasks, type InboxTask } from '@/lib/task-inbox';
import { useDirectionStore } from '@/stores/direction-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/**
 * Admin / Consultant: the pending-action list, loaded once per page and shared by what reads it (the supervision
 * inbox on /dashboard, the "Actions en attente" figure on /reports, the same count), and the page's one direction
 * filter, shown in its header, which scopes everything on the page.
 */
export interface Supervision extends PendingActionInput {
  /** Every pending task, all directions; null while loading */
  allTasks: InboxTask[] | null;
  /** The tasks of the selected direction; null while loading */
  tasks: InboxTask[] | null;
  /** 'all' or a direction id */
  direction: string;
  setDirection: (direction: string) => void;
}

const SupervisionContext = createContext<Supervision | null>(null);

export function SupervisionProvider({ children }: { children: ReactNode }) {
  const input = usePendingActionInput();
  const [direction, setDirection] = useState('all');
  const allTasks = useMemo(() => (input.projects ? getAllPendingTasks(input.projects) : null), [input.projects]);
  const tasks = useMemo(
    () => (allTasks && direction !== 'all' ? allTasks.filter(t => t.directionId === direction) : allTasks),
    [allTasks, direction]
  );
  return (
    <SupervisionContext.Provider value={{ ...input, allTasks, tasks, direction, setDirection }}>
      {children}
    </SupervisionContext.Provider>
  );
}

export function useSupervision(): Supervision {
  const value = useContext(SupervisionContext);
  if (!value) throw new Error('useSupervision outside SupervisionProvider');
  return value;
}

/** The page's direction filter, for the PageHeader's actions. */
export function DirectionFilter() {
  const { direction, setDirection } = useSupervision();
  const { directions } = useDirectionStore();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="direction-filter" className="text-sm font-medium">
        Direction
      </label>
      <Select value={direction} onValueChange={setDirection}>
        <SelectTrigger id="direction-filter" className="w-56 max-sm:w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Toutes les directions</SelectItem>
          {directions
            .filter(d => d.id !== 'dir-admin')
            .map(d => (
              <SelectItem key={d.id} value={d.id}>
                {d.abbreviation ? `${d.abbreviation} — ${d.name}` : d.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}
