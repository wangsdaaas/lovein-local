import { requireOptionalNativeModule } from 'expo-modules-core';

export interface LiveActivityState {
  sessionId: string;
  kind: 'lock' | 'track' | 'ble';
  title: string;
  label: string;
  detail: string;
  startedAt: number;
  endsAt?: number;
  done: boolean;
}

interface NativeLocalLive {
  areActivitiesEnabled(): boolean;
  startActivity(payload: Record<string, unknown>): Promise<string | null>;
  updateActivity(activityId: string | null, payload: Record<string, unknown>): Promise<boolean>;
  endActivity(activityId: string | null, payload: Record<string, unknown> | null): Promise<boolean>;
}

const nativeMod = requireOptionalNativeModule<NativeLocalLive>('LocalLive');

let currentState: LiveActivityState | null = null;
let activeNativeId: string | null = null;
const listeners = new Set<(state: LiveActivityState | null) => void>();

function notify() {
  for (const fn of listeners) {
    fn(currentState);
  }
}

export const LocalLive = {
  isNativeAvailable: Boolean(nativeMod),

  getState(): LiveActivityState | null {
    return currentState;
  },

  subscribe(listener: (state: LiveActivityState | null) => void): () => void {
    listeners.add(listener);
    listener(currentState);
    return () => {
      listeners.delete(listener);
    };
  },

  async startOrUpdate(state: LiveActivityState): Promise<void> {
    const isSame = currentState?.sessionId === state.sessionId;
    currentState = state;
    notify();

    if (!nativeMod) return;
    const payload = {
      sessionId: state.sessionId,
      kind: state.kind,
      title: state.title,
      label: state.label,
      detail: state.detail,
      startedAt: state.startedAt,
      endsAt: state.endsAt ?? null,
      done: state.done,
    };
    try {
      if (!isSame || !activeNativeId) {
        activeNativeId = await nativeMod.startActivity(payload);
      } else {
        await nativeMod.updateActivity(activeNativeId, payload);
      }
    } catch {
      // Non-fatal on simulators or disabled Live Activities
    }
  },

  async end(): Promise<void> {
    currentState = null;
    notify();
    if (nativeMod && activeNativeId) {
      const id = activeNativeId;
      activeNativeId = null;
      try {
        await nativeMod.endActivity(id, null);
      } catch {
        // Ignore
      }
    }
  },
};
