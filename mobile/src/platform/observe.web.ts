// Browser: Expo Observe measures only the iOS and Android apps, so nothing of it is in the web build.
import type { ComponentType } from 'react';

export const observed = (Root: ComponentType): ComponentType => Root;
export function markInteractive() {}
export function reportError(_e: unknown, _where: string) {}
