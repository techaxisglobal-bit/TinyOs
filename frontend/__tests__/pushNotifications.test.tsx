import { act } from '@testing-library/react-native';

import {
  formatNotificationRelativeTime,
  hasPromptedPushForUser,
  markPushPromptedForUser,
} from '@/lib/notifications';
import { appStorage } from '@/lib/storage';
import { useAppStore } from '@/stores/appStore';

import { seedTestSession } from './support/testSession';

describe('Push Notifications System & Event Wiring', () => {
  beforeEach(() => {
    appStorage.remove('TINYOS_PUSH_PROMPTED_V1_user-abc');
    appStorage.remove('TINYOS_PUSH_PROMPTED_V1_user-other');
  });

  it('tracks one-time push permission prompt per user and formats relative times', () => {
    expect(hasPromptedPushForUser('user-abc')).toBe(false);
    markPushPromptedForUser('user-abc');
    expect(hasPromptedPushForUser('user-abc')).toBe(true);
    expect(hasPromptedPushForUser('user-other')).toBe(false);

    expect(formatNotificationRelativeTime(new Date().toISOString())).toBe('Just now');
    expect(formatNotificationRelativeTime(new Date(Date.now() - 5 * 60_000).toISOString())).toBe('5m ago');
    expect(formatNotificationRelativeTime(new Date(Date.now() - 3 * 3600_000).toISOString())).toBe('3h ago');
  });

  it('deduplicates local and remote notifications in appStore and honors markNotificationRead', () => {
    act(() => {
      seedTestSession('parent');
      const store = useAppStore.getState();
      store.appendLocalNotification({
        id: 'notif-test-1',
        roleTarget: 'parent',
        title: 'Saplings Meeting',
        body: 'Parent–teacher check-in Friday at 3 PM.',
        category: 'reminder',
        route: '/calendar',
      });
      // Duplicate ID must not create a second entry
      store.appendLocalNotification({
        id: 'notif-test-1',
        roleTarget: 'parent',
        title: 'Saplings Meeting',
        body: 'Duplicate',
        category: 'reminder',
        route: '/calendar',
      });
    });

    const matches = useAppStore.getState().notifications.filter((n) => n.id === 'notif-test-1');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.unread).toBe(true);

    act(() => {
      useAppStore.getState().markNotificationRead('notif-test-1');
    });
    expect(useAppStore.getState().notifications.find((n) => n.id === 'notif-test-1')?.unread).toBe(false);
  });

  it('emits in-app notifications for announcements, meetings (with classroomId), and parent absences', () => {
    act(() => {
      seedTestSession('director');
      useAppStore.getState().postAnnouncement({
        title: 'School Closed Friday',
        body: 'Weather advisory — center closed tomorrow.',
        priority: 'emergency',
      });
      useAppStore.getState().addCalendarEvent({
        title: 'Spring Parent–Teacher Conferences',
        dateLabel: 'Mon, Dec 28',
        timeRange: '4:00 PM – 6:00 PM',
        location: 'Saplings Room',
        classroomId: useAppStore.getState().classrooms[0]?.id ?? null,
        category: 'meeting',
        description: 'Review developmental portfolios.',
      });
    });

    const directorNotifs = useAppStore.getState().notifications;
    expect(directorNotifs.some((n) => n.title.includes('School Closed Friday'))).toBe(true);
    expect(
      directorNotifs.some((n) => n.title.includes('Meeting Scheduled') && n.route === '/calendar')
    ).toBe(true);
    expect(useAppStore.getState().calendarEvents[0]?.classroomId).toBe(
      useAppStore.getState().classrooms[0]?.id ?? null
    );

    act(() => {
      seedTestSession('parent');
      const child = useAppStore.getState().children.find((c) =>
        c.guardianIds.includes(useAppStore.getState().currentUser!.id)
      );
      if (child) {
        useAppStore.getState().reportParentAbsence(child.id, 'Doctor visit');
      }
    });

    expect(
      useAppStore.getState().notifications.some((n) => n.title.startsWith('Absence Notice'))
    ).toBe(true);
  });
});
