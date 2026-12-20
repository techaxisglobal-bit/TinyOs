import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockChildIdParam: string | undefined = 'cccccccc-cccc-4ccc-8ccc-cccccccccc01';

jest.mock('@/lib/supabase', () => {
  const actual = jest.requireActual('@/lib/supabase');
  return {
    ...actual,
    isSupabaseConfigured: false,
  };
});

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(() => false),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
  useLocalSearchParams: () => ({ childId: mockChildIdParam }),
}));

import OwnerAnalyticsScreen from '@/app/(center)/analytics';
import OwnerClassesAndCurriculumScreen from '@/app/(center)/classes';
import DirectorUsersScreen from '@/app/(center)/users';
import ChildProfileModal from '@/app/child/[childId]';
import { evaluateChildAccess, canAccessChild, isRoleAuthorized } from '@/lib/auth/rbac';
import { useAppStore } from '@/stores/appStore';

import { seedTestSession } from './support/testSession';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Center Admin Child Profile Access, States, Edit & Route Links', () => {
  afterEach(async () => {
    jest.clearAllMocks();
    mockChildIdParam = 'cccccccc-cccc-4ccc-8ccc-cccccccccc01';
    await act(async () => {
      useAppStore.getState().resetSessionData();
    });
  });

  it('evaluates center_admin, parent, and teacher child permissions strictly without cross-center leaks', () => {
    const centerAId = 'center-a-uuid';
    const centerBId = 'center-b-uuid';

    const adminCenterA = {
      id: 'admin-1',
      organizationId: centerAId,
      centerId: centerAId,
      role: 'center_admin',
      assignedClassroomIds: [] as string[],
      childIds: [] as string[],
    };
    const childInCenterA = {
      id: 'child-a',
      organizationId: centerAId,
      centerId: centerAId,
      classroomId: 'room-unassigned',
      guardianIds: ['other-parent'],
    };
    const childInCenterB = {
      id: 'child-b',
      organizationId: centerBId,
      centerId: centerBId,
      classroomId: 'room-b',
      guardianIds: [] as string[],
    };
    const childMissingCenter = {
      id: 'child-null',
      organizationId: '',
      centerId: null,
      classroomId: 'room-a',
      guardianIds: [] as string[],
    };

    expect(evaluateChildAccess(adminCenterA, childInCenterA)).toEqual({
      allowed: true,
      reason: 'allowed',
      normalizedRole: 'director',
      userCenterId: centerAId,
      childCenterId: centerAId,
    });
    expect(canAccessChild(adminCenterA, childInCenterA)).toBe(true);

    expect(evaluateChildAccess(adminCenterA, childInCenterB)).toEqual({
      allowed: false,
      reason: 'center_mismatch',
      normalizedRole: 'director',
      userCenterId: centerAId,
      childCenterId: centerBId,
    });
    expect(canAccessChild(adminCenterA, childInCenterB)).toBe(false);

    expect(evaluateChildAccess(adminCenterA, childMissingCenter).reason).toBe(
      'missing_child_center_id'
    );
    expect(
      evaluateChildAccess({ ...adminCenterA, organizationId: '', centerId: '' }, childMissingCenter)
        .reason
    ).toBe('missing_user_center_id');

    expect(
      isRoleAuthorized(
        {
          ...adminCenterA,
          email: 'admin@center-a.test',
          fullName: 'Admin',
          role: 'center_admin' as never,
          locale: 'en',
          biometricEnabled: false,
          notificationPreferences: { push: true, email: true, sms: false, emergencyBypass: true },
        },
        'edit_child_profile'
      )
    ).toBe(true);

    // Teacher scoped strictly to assigned classroom in own center
    const teacher = {
      id: 'teacher-1',
      organizationId: centerAId,
      role: 'teacher',
      assignedClassroomIds: ['room-1'],
      childIds: [] as string[],
    };
    expect(canAccessChild(teacher, { ...childInCenterA, classroomId: 'room-1' })).toBe(true);
    expect(evaluateChildAccess(teacher, { ...childInCenterA, classroomId: 'room-2' }).reason).toBe(
      'not_assigned_classroom'
    );

    // Parent scoped strictly to linked children in own center
    const parent = {
      id: 'parent-1',
      organizationId: centerAId,
      role: 'parent',
      assignedClassroomIds: ['room-1'],
      childIds: ['child-a'],
    };
    expect(canAccessChild(parent, childInCenterA)).toBe(true);
    expect(evaluateChildAccess(parent, { ...childInCenterA, id: 'child-other', guardianIds: [] }).reason).toBe(
      'not_linked_guardian'
    );
  });

  it('allows center_admin to view and edit a child profile in their own center', async () => {
    seedTestSession('director');
    const anyRoomChild = useAppStore.getState().children[5];
    mockChildIdParam = anyRoomChild.id;

    const view = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ChildProfileModal />
      </SafeAreaProvider>
    );

    expect(view.getByText(`${anyRoomChild.firstName} ${anyRoomChild.lastName}`)).toBeTruthy();
    expect(view.getByText('Edit')).toBeTruthy();

    await fireEvent.press(view.getByText('Edit'));
    await fireEvent.changeText(view.getByDisplayValue(anyRoomChild.firstName), 'UpdatedFirst');
    await fireEvent.press(view.getByText('Save Changes'));

    const updated = useAppStore.getState().children.find((c) => c.id === anyRoomChild.id);
    expect(updated?.firstName).toBe('UpdatedFirst');
    await view.unmount();
  });

  it('distinguishes not_found, not_permitted, and load_error states with Retry and role home navigation', async () => {
    seedTestSession('director');

    // 1. Not found -> clean not found state + Return to Home goes to /(center)/pulse
    mockChildIdParam = 'non-existent-child-id';
    const notFoundView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ChildProfileModal />
      </SafeAreaProvider>
    );
    expect(notFoundView.getByText('Child profile not found')).toBeTruthy();
    await fireEvent.press(notFoundView.getByText('Return to Home'));
    expect(router.replace).toHaveBeenCalledWith('/(center)/pulse');
    await notFoundView.unmount();

    jest.clearAllMocks();

    // 2. Cross-center -> Not permitted with center mismatch explanation
    useAppStore.setState((s) => ({
      children: [
        ...s.children,
        {
          id: 'foreign-child-1',
          organizationId: 'other-center-id',
          centerId: 'other-center-id',
          siteId: 'other-site',
          classroomId: 'other-room',
          firstName: 'Secret',
          lastName: 'Child',
          dob: '2024-01-01',
          avatarColor: '#999',
          allergies: [],
          emergencyContacts: [],
          enrollmentStatus: 'enrolled',
          guardianIds: [],
        },
      ],
    }));
    mockChildIdParam = 'foreign-child-1';
    const deniedView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ChildProfileModal />
      </SafeAreaProvider>
    );
    expect(deniedView.getByText('Profile unavailable')).toBeTruthy();
    expect(
      deniedView.getByText(
        'This child belongs to a different center and cannot be viewed from your current workspace.'
      )
    ).toBeTruthy();
    await fireEvent.press(deniedView.getByText('Return to Home'));
    expect(router.replace).toHaveBeenCalledWith('/(center)/pulse');
    await deniedView.unmount();

    jest.clearAllMocks();

    // 3. Load / RLS error -> shows Retry button that invokes workspace refresh
    const refreshSpy = jest.spyOn(useAppStore.getState(), 'refreshWorkspaceData').mockResolvedValue();
    useAppStore.setState({ workspaceLoadError: 'permission denied for table children' });
    mockChildIdParam = 'non-existent-child-id';
    const loadErrorView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ChildProfileModal />
      </SafeAreaProvider>
    );
    expect(loadErrorView.getByText("Couldn't load child profile")).toBeTruthy();
    await fireEvent.press(loadErrorView.getByText('Retry'));
    expect(refreshSpy).toHaveBeenCalled();
    await loadErrorView.unmount();
  });

  it('links to child profiles from Users, Classes, and Reports screens for the center admin', async () => {
    seedTestSession('director');

    const firstChild = useAppStore.getState().children[0];

    // Reports / Analytics
    const analyticsView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <OwnerAnalyticsScreen />
      </SafeAreaProvider>
    );
    await fireEvent.press(analyticsView.getByText(`${firstChild.firstName} ${firstChild.lastName}`));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/child/[childId]',
      params: { childId: firstChild.id },
    });
    await analyticsView.unmount();
    jest.clearAllMocks();

    // Classes
    const classesView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <OwnerClassesAndCurriculumScreen />
      </SafeAreaProvider>
    );
    await fireEvent.press(classesView.getByText(`${firstChild.firstName} ${firstChild.lastName}`));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/child/[childId]',
      params: { childId: firstChild.id },
    });
    await classesView.unmount();
    jest.clearAllMocks();

    // Users -> Children segment
    const usersView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <DirectorUsersScreen />
      </SafeAreaProvider>
    );
    const count = useAppStore.getState().children.length;
    await fireEvent.press(usersView.getByText(`Children (${count})`));
    await fireEvent.press(usersView.getByText(`${firstChild.firstName} ${firstChild.lastName}`));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/child/[childId]',
      params: { childId: firstChild.id },
    });
    await usersView.unmount();
  });
});
