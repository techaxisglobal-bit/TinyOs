import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { GlassButton, GlassCard, RoomBubble } from '@/design-system';
import type { Classroom } from '@/lib/types/domain';

describe('Liquid Glass Design System', () => {
  it('renders GlassCard and GlassButton and fires onPress', async () => {
    const onPress = jest.fn();
    const { getByText } = await render(
      <GlassCard>
        <GlassButton label="Pay Tuition" onPress={onPress} />
      </GlassCard>
    );

    fireEvent.press(getByText('Pay Tuition'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders RoomBubble with headcount and over-ratio accessibility label', async () => {
    const room: Classroom = {
      id: 'room-1',
      organizationId: 'org-1',
      siteId: 'site-1',
      name: 'Saplings',
      ageGroup: 'preschool',
      targetRatioChildren: 4,
      targetRatioStaff: 1,
      capacity: 12,
      colorToken: 'violet',
      activeStaffCount: 1,
    };

    const { getByLabelText, getByText } = await render(
      <RoomBubble
        classroom={room}
        ratio={{ presentCount: 5, staffCount: 1, maxAllowed: 4, isOverRatio: true, utilization: 1.25 }}
        onPress={jest.fn()}
      />
    );

    expect(getByText('Saplings')).toBeTruthy();
    expect(getByLabelText('Saplings: 5 of 4 max ratio')).toBeTruthy();
  });
});

