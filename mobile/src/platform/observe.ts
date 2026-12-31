// Expo Observe (decision 357): how fast the app starts on real phones, and what crashes there. Anonymous, iOS and Android only.
// Store builds made before it lack its native half and still get today's JavaScript over the air, where a plain import would
// crash them at launch. So it loads only where that half exists; everywhere else every call here does nothing.
import type { ComponentType } from 'react';
import { requireOptionalNativeModule } from 'expo';

type Kit = typeof import('expo-observe');
const kit: Kit | null = requireOptionalNativeModule('ExpoObserve') && requireOptionalNativeModule('ExpoAppMetrics')
  ? (require('expo-observe') as Kit) : null;

/** Wraps the app's root: measures the time to the first render. */
export const observed = (Root: ComponentType): ComponentType => (kit ? kit.ObserveRoot.wrap(Root) : Root);
/** The game can be played now. Only the first call of a launch counts. */
export function markInteractive() { kit?.Observe.markInteractive(); }
/** An error the game got over, and where it happened. Unhandled ones report themselves. */
export function reportError(e: unknown, where: string) { kit?.Observe.reportError(e, { attributes: { where } }); }
