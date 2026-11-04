'use client';

// Inspired by react-hot-toast library
import * as React from 'react';

import type { ToastActionElement, ToastProps } from '@/components/ui/toast';

// Several toasts can be visible at once so a follow-up toast (e.g. a retry hint) no longer hides an error.
const TOAST_LIMIT = 3;
const TOAST_REMOVE_DELAY = 5000;
// Errors stay until the user dismisses them (WCAG 2.2.1 / 3.3.1): a 2-5 s error is easy to miss.
const ERROR_TOAST_DURATION = Infinity;

type ToasterToast = ToastProps & {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: ToastActionElement;
  duration?: number;
};

const actionTypes = {
  ADD_TOAST: 'ADD_TOAST',
  UPDATE_TOAST: 'UPDATE_TOAST',
  DISMISS_TOAST: 'DISMISS_TOAST',
  REMOVE_TOAST: 'REMOVE_TOAST',
} as const;

let count = 0;

function genId() {
  count = (count + 1) % Number.MAX_SAFE_INTEGER;
  return count.toString();
}

type ActionType = typeof actionTypes;

type Action =
  | {
      type: ActionType['ADD_TOAST'];
      toast: ToasterToast;
    }
  | {
      type: ActionType['UPDATE_TOAST'];
      toast: Partial<ToasterToast>;
    }
  | {
      type: ActionType['DISMISS_TOAST'];
      toastId?: ToasterToast['id'];
    }
  | {
      type: ActionType['REMOVE_TOAST'];
      toastId?: ToasterToast['id'];
    };

interface State {
  toasts: ToasterToast[];
}

const toastTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

const addToRemoveQueue = (toastId: string) => {
  if (toastTimeouts.has(toastId)) {
    return;
  }

  const timeout = setTimeout(() => {
    toastTimeouts.delete(toastId);
    dispatch({
      type: 'REMOVE_TOAST',
      toastId: toastId,
    });
  }, TOAST_REMOVE_DELAY);

  toastTimeouts.set(toastId, timeout);
};

function getEnhancedDescription(description: React.ReactNode): React.ReactNode {
  if (typeof description !== 'string') return description;

  if (description.includes('Failed to fetch')) {
    if (description.includes('ECONNREFUSED')) {
      return "Impossible de se connecter au serveur. Veuillez vérifier que le serveur est en cours d'exécution.";
    }
    if (description.includes('Not Found')) {
      return "La ressource demandée n'a pas été trouvée sur le serveur.";
    }
    return 'Une erreur de connexion est survenue. Veuillez vérifier votre connexion internet et réessayer.';
  }

  // Enhanced error messages for common network errors
  if (description.includes('Network Error') || description.includes('network error')) {
    return 'Erreur de connexion. Veuillez vérifier votre connexion internet et réessayer.';
  }

  if (description.includes('timeout') || description.includes('Timeout')) {
    return 'La requête prend trop de temps. Veuillez réessayer dans quelques instants.';
  }

  if (description.includes('401') || description.includes('Unauthorized')) {
    return 'Votre session a expiré. Veuillez vous reconnecter pour continuer.';
  }

  if (description.includes('403') || description.includes('Forbidden')) {
    return "Vous n'avez pas les autorisations nécessaires pour effectuer cette action.";
  }

  if (description.includes('500') || description.includes('Internal Server Error')) {
    return 'Une erreur est survenue sur le serveur. Notre équipe technique a été notifiée. Veuillez réessayer dans quelques instants.';
  }

  if (description.includes('503') || description.includes('Service Unavailable')) {
    return 'Le service est temporairement indisponible. Veuillez réessayer dans quelques minutes.';
  }

  return description;
}

export const reducer = (state: State, action: Action): State => {
  switch (action.type) {
    case 'ADD_TOAST':
      return {
        ...state,
        toasts: [action.toast, ...state.toasts].slice(0, TOAST_LIMIT),
      };

    case 'UPDATE_TOAST':
      return {
        ...state,
        toasts: state.toasts.map(t => (t.id === action.toast.id ? { ...t, ...action.toast } : t)),
      };

    case 'DISMISS_TOAST': {
      const { toastId } = action;

      // For manual dismissals, use a short delay before removing
      // For automatic dismissals, let Radix UI handle it through the duration prop
      if (toastId) {
        // Manual dismissal - use a short delay
        const timeout = setTimeout(() => {
          dispatch({
            type: 'REMOVE_TOAST',
            toastId: toastId,
          });
        }, 200); // 200ms delay for manual dismissals

        toastTimeouts.set(toastId, timeout);
      } else {
        // Dismiss all toasts - use a short delay for each
        state.toasts.forEach(toast => {
          const timeout = setTimeout(() => {
            dispatch({
              type: 'REMOVE_TOAST',
              toastId: toast.id,
            });
          }, 200); // 200ms delay for manual dismissals

          toastTimeouts.set(toast.id, timeout);
        });
      }

      return {
        ...state,
        toasts: state.toasts.map(t =>
          t.id === toastId || toastId === undefined
            ? {
                ...t,
                open: false,
              }
            : t
        ),
      };
    }
    case 'REMOVE_TOAST':
      if (action.toastId === undefined) {
        return {
          ...state,
          toasts: [],
        };
      }
      return {
        ...state,
        toasts: state.toasts.filter(t => t.id !== action.toastId),
      };
  }
};

const listeners: Array<(state: State) => void> = [];

let memoryState: State = { toasts: [] };

function dispatch(action: Action) {
  memoryState = reducer(memoryState, action);
  listeners.forEach(listener => {
    listener(memoryState);
  });
}

type Toast = Omit<ToasterToast, 'id'>;

function toast({ duration, ...props }: Toast) {
  const id = genId();
  const effectiveDuration = duration ?? (props.variant === 'destructive' ? ERROR_TOAST_DURATION : TOAST_REMOVE_DELAY);

  const update = (props: ToasterToast) =>
    dispatch({
      type: 'UPDATE_TOAST',
      toast: { ...props, id },
    });
  const dismiss = () => dispatch({ type: 'DISMISS_TOAST', toastId: id });

  dispatch({
    type: 'ADD_TOAST',
    toast: {
      ...props,
      duration: effectiveDuration,
      description: getEnhancedDescription(props.description),
      id,
      open: true,
      onOpenChange: open => {
        if (!open) dismiss();
      },
    },
  });

  return {
    id: id,
    dismiss,
    update,
  };
}

function useToast() {
  const [state, setState] = React.useState<State>(memoryState);

  React.useEffect(() => {
    listeners.push(setState);
    return () => {
      const index = listeners.indexOf(setState);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    };
  }, [state]);

  return {
    ...state,
    toast,
    dismiss: (toastId?: string) => dispatch({ type: 'DISMISS_TOAST', toastId }),
  };
}

export { useToast, toast };
