import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { BeacioError } from '@beacio/core';
import type {
  BackgroundConnectionOptions,
  BackgroundProgram,
  BackgroundProgramReply,
  BackgroundRegistration,
  BeaconScanningOptions,
  CharacteristicNotificationOptions,
  NotificationPermissionState,
  NotificationTemplate,
  BeacioBackgroundPrograms,
  BeacioBackgroundSync,
} from '@beacio/core';
import { useBeacio } from '../core/BeacioProvider';
import type { UseBackgroundSyncOptions, UseBackgroundSyncReturn } from '../types';

// useLayoutEffect on the client; useEffect on the server, where layout effects
// never run and React before 19 warns about them.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const UNSUPPORTED_ERROR = new BeacioError(
  'GATT_OPERATION_FAILED',
  'Background sync is not supported on this platform.',
);

/**
 * The list as beacio gives it, plus the rules that it leaves out. After a restart beacio lists a rule only if the
 * person approved it. The entry of an open or declined question stays then, so the page still shows the question and
 * a later read renders the approval. A newer registration can take over the ID. Nothing of the earlier one stays.
 */
function withQuestions(
  listed: Array<BackgroundRegistration>, shown: Array<BackgroundRegistration>,
): Array<BackgroundRegistration> {
  return listed.map(entry => (entry.rule ? entry : shown.find(({ id, createdAt, rule }) =>
    id === entry.id && createdAt >= entry.createdAt && rule && rule.state !== 'granted' && !rule.active) ?? entry));
}

export function useBackgroundSync(
  options: UseBackgroundSyncOptions = {},
): UseBackgroundSyncReturn {
  const context = useBeacio();
  const sync = context.core.backgroundSync;
  const autoFetch = options.autoFetch ?? false;

  const [permissionState, setPermissionState] = useState<NotificationPermissionState | null>(null);
  const [registrations, setRegistrations] = useState<Array<BackgroundRegistration>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<BeacioError | null>(null);

  const mountedRef = useRef(true);
  const syncRef = useRef<BeacioBackgroundSync & BeacioBackgroundPrograms>(sync);

  // Until the site is allowed, which can happen on the Connect tap itself, the core reads the platform
  // as native. The extension's `window.beacioIOS` is there from the start.
  const isSupported = context.core.isSupported
    && (context.core.platform === 'safari-extension' || 'beacioIOS' in globalThis);

  useEffect(() => {
    syncRef.current = sync;
  }, [sync]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // autoFetch: fetch registrations on mount
  useEffect(() => {
    if (!autoFetch || !isSupported) {return;}

    let cancelled = false;

    const fetchRegistrations = async () => {
      try {
        const result = await syncRef.current.getRegistrations();
        if (!cancelled && mountedRef.current) {
          setRegistrations(result);
        }
      } catch {
        // The list stays empty: the caller tells "none" from "unknown" with list() and `error`.
      }
    };

    void fetchRegistrations();

    return () => {
      cancelled = true;
    };
  }, [autoFetch, isSupported]);

  // A rule's status object changes in place: the person's answer, a Stop in beacio, the end of its
  // session. Each change renders the entries again at once, then reads the list once, so a connection
  // that ended with its rule leaves it. A failed read keeps the entries and is not repeated. When the
  // entries change during a read, its result is dropped and the list is read again. A layout effect,
  // so no change falls between the commit and the listener. A page that is shown again reads once too:
  // iOS can end beacio's extension meanwhile, and a page answered by an earlier process is told no more.
  const ruleChangesRef = useRef(0);
  const ruleChangesReadRef = useRef(0);
  useIsomorphicLayoutEffect(() => {
    let current = true;
    const rules = registrations.flatMap(({ rule }) => (rule ? [rule] : []));
    const onChange = () => {
      ruleChangesRef.current += 1;
      setRegistrations(prev => [...prev]);
    };
    const readAgain = async (changes: number) => {
      let result: Array<BackgroundRegistration> | null = null;
      try {
        result = await syncRef.current.getRegistrations();
      } catch {
        // Keep the entries.
      }
      if (!current) {return;}
      ruleChangesReadRef.current = changes;
      if (!result) {return;}
      setRegistrations(withQuestions(result, registrations));
    };

    const onReturn = () => {if (!document.hidden) {onChange();}};
    for (const rule of rules) {rule.addEventListener('change', onChange);}
    if (rules.length > 0) {document.addEventListener('visibilitychange', onReturn);}
    if (ruleChangesReadRef.current !== ruleChangesRef.current) {void readAgain(ruleChangesRef.current);}

    return () => {
      current = false;
      for (const rule of rules) {rule.removeEventListener('change', onChange);}
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [registrations]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const requestPermission = useCallback(async (): Promise<NotificationPermissionState | null> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return null;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const state = await syncRef.current.requestPermission();
      if (mountedRef.current) {
        setPermissionState(state);
        setIsLoading(false);
      }
      return state;
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
      return null;
    }
  }, [isSupported]);

  const requestBackgroundConnection = useCallback(async (
    connectionOptions: BackgroundConnectionOptions,
  ): Promise<BackgroundRegistration | null> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return null;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const registration = await syncRef.current.requestBackgroundConnection(connectionOptions);
      if (mountedRef.current) {
        setRegistrations(prev => [
          ...prev.filter(r => r.id !== registration.id && r.type !== 'connection'),
          registration,
        ]);
        setIsLoading(false);
      }
      return registration;
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
      return null;
    }
  }, [isSupported]);

  const registerCharacteristicNotifications = useCallback(async (
    notificationOptions: CharacteristicNotificationOptions,
  ): Promise<BackgroundRegistration | null> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return null;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const registration = await syncRef.current.registerCharacteristicNotifications(notificationOptions);
      if (mountedRef.current) {
        setRegistrations(prev => [...prev.filter(r => r.id !== registration.id), registration]);
        setIsLoading(false);
      }
      return registration;
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
      return null;
    }
  }, [isSupported]);

  const registerBeaconScanning = useCallback(async (
    scanOptions: BeaconScanningOptions,
  ): Promise<BackgroundRegistration | null> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return null;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const registration = await syncRef.current.registerBeaconScanning(scanOptions);
      if (mountedRef.current) {
        setRegistrations(prev => [...prev.filter(r => r.id !== registration.id), registration]);
        setIsLoading(false);
      }
      return registration;
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
      return null;
    }
  }, [isSupported]);

  const list = useCallback(async (): Promise<Array<BackgroundRegistration>> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return [];
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const result = await syncRef.current.getRegistrations();
      if (mountedRef.current) {
        setRegistrations(shown => withQuestions(result, shown));
        setIsLoading(false);
      }
      return result;
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
      return [];
    }
  }, [isSupported]);

  const unregister = useCallback(async (registrationId: string): Promise<void> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      await syncRef.current.unregister(registrationId);
      if (mountedRef.current) {
        setRegistrations(prev => prev.filter(r => r.id !== registrationId));
        setIsLoading(false);
      }
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
    }
  }, [isSupported]);

  const update = useCallback(async (
    registrationId: string,
    template: Partial<NotificationTemplate>,
  ): Promise<void> => {
    if (!isSupported) {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      await syncRef.current.update(registrationId, template);
      if (mountedRef.current) {
        setIsLoading(false);
      }
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
    }
  }, [isSupported]);

  const declareProgram = useCallback(async (
    program: BackgroundProgram,
  ): Promise<BackgroundProgramReply | null> => {
    if (!isSupported || typeof syncRef.current.declareProgram !== 'function') {
      if (mountedRef.current) {setError(UNSUPPORTED_ERROR);}
      return null;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const reply = await syncRef.current.declareProgram(program);
      if (mountedRef.current) {
        setIsLoading(false);
      }
      return reply;
    } catch (error_) {
      if (mountedRef.current) {
        setError(BeacioError.from(error_));
        setIsLoading(false);
      }
      return null;
    }
  }, [isSupported]);

  return {
    permissionState,
    registrations,
    isLoading,
    error,
    isSupported,
    requestPermission,
    requestBackgroundConnection,
    declareProgram,
    registerCharacteristicNotifications,
    registerBeaconScanning,
    list,
    unregister,
    update,
    clearError,
  };
}
