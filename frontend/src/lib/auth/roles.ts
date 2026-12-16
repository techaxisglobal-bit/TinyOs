import type { Href } from 'expo-router';

import type { UserRole } from '@/lib/types/domain';

export type AppRole = UserRole;
export type DbRole = 'parent' | 'teacher' | 'center_admin';
export type RouteGroupName = '(parent)' | '(teacher)' | '(center)';

/**
 * Canonical mapping from normalized app role to Expo Router tab group.
 * Every route guard and post-auth redirect derives the target group from here.
 */
export const ROLE_TO_GROUP: Record<AppRole, RouteGroupName> = {
  parent: '(parent)',
  teacher: '(teacher)',
  director: '(center)',
};

/** Canonical landing tab route for each authenticated role. */
export const ROLE_HOME_ROUTE: Record<AppRole, Href> = {
  parent: '/(parent)/today',
  teacher: '/(teacher)/room',
  director: '/(center)/pulse',
};

const RAW_ROLE_TO_APP_ROLE: Record<string, AppRole> = {
  parent: 'parent',
  guardian: 'parent',
  teacher: 'teacher',
  staff: 'teacher',
  director: 'director',
  center: 'director',
  center_admin: 'director',
  admin: 'director',
  owner: 'director',
};

/** Expected raw strings accepted by `normalizeRole()` before normalization. */
export const EXPECTED_DB_ROLE_VALUES = ['parent', 'teacher', 'center_admin', 'director'] as const;

/**
 * Normalizes any database/metadata role value (trims whitespace, lowercases) into
 * the canonical client `AppRole`, or `null` if missing or unrecognized.
 */
export function normalizeRole(raw: unknown): AppRole | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  return RAW_ROLE_TO_APP_ROLE[cleaned] ?? null;
}

/** Formats any unknown role value via `JSON.stringify` for diagnostics/error reporting. */
export function formatRawRole(raw: unknown): string {
  try {
    return JSON.stringify(raw ?? null);
  } catch {
    return String(raw);
  }
}

/** Returns the single permitted Expo Router tab group `(parent)` / `(teacher)` / `(center)`. */
export function getAllowedGroupForRole(rawRole: unknown): RouteGroupName | null {
  const role = normalizeRole(rawRole);
  return role ? ROLE_TO_GROUP[role] : null;
}

/** Returns the landing screen href for a valid role, or `null` when role is invalid. */
export function getHomeHrefForRole(rawRole: unknown): Href | null {
  const role = normalizeRole(rawRole);
  return role ? ROLE_HOME_ROUTE[role] : null;
}
