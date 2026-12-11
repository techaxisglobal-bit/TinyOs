import { DEMO_ORG, DEMO_SITES, DEMO_USERS } from '@/lib/demoSeed';
import type { AuthProviderId, Membership, UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

/**
 * Jest test fixture helper that seeds a hydrated authenticated workspace session without
 * keeping any demo login bypass in runtime application code.
 */
export function seedTestSession(
  role: UserRole,
  options?: { linkedProviders?: AuthProviderId[] }
): void {
  const user = { ...DEMO_USERS[role] };
  const providers = options?.linkedProviders ?? ['email'];
  const membership: Membership = {
    id: `test-mem-${role}`,
    organizationId: DEMO_ORG.id,
    organizationName: DEMO_ORG.name,
    role,
    isOwner: role === 'director',
    siteId: DEMO_SITES[0].id,
    classroomIds: user.assignedClassroomIds,
    childIds: user.childIds,
    status: 'active',
  };

  useAppStore.getState().hydrateDemoData();
  useAppStore.setState((state) => ({
    currentUser: {
      ...user,
      authProvider: providers[0],
      authProviders: providers,
    },
    isLocked: false,
    activeChildId: user.childIds[0] ?? state.children[0]?.id ?? null,
    activeClassroomId: user.assignedClassroomIds[0] ?? state.classrooms[0]?.id ?? null,
  }));

  useAuthStore.setState({
    initialized: true,
    loading: false,
    status: 'authenticated',
    signOutReason: null,
    pendingUser: null,
    linkedProviders: providers,
    memberships: [membership],
    activeMembership: membership,
  });
}
