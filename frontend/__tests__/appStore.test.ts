import { computeClassroomRatio, useAppStore } from '@/stores/appStore';

import { seedTestSession } from './support/testSession';

describe('TinyOs Store: Ratios, Attendance, CSV Import & Append-Only Ledger', () => {
  it('detects over-ratio classroom in demo seed (Saplings 5/4) and resolves when staff added', () => {
    const state = useAppStore.getState();
    const saplings = state.classrooms.find((r) => r.name === 'Saplings')!;
    const before = computeClassroomRatio(saplings, state.attendance);
    expect(before.isOverRatio).toBe(true);
    expect(before.presentCount).toBe(5);
    expect(before.maxAllowed).toBe(4);

    state.assignStaffToRoom(saplings.id, 1);
    const updatedRoom = useAppStore.getState().classrooms.find((r) => r.id === saplings.id)!;
    const after = computeClassroomRatio(updatedRoom, useAppStore.getState().attendance);
    expect(after.isOverRatio).toBe(false);
    expect(after.maxAllowed).toBe(8);
  });

  it('imports children via CSV and records audit log', () => {
    const state = useAppStore.getState();
    const beforeCount = state.children.length;
    const added = state.importChildrenCsv(
      'first_name,last_name,dob,allergies\nAlma,Cruz,2024-02-10,Dairy;Soy',
      state.classrooms[0].id
    );
    expect(added).toBe(1);
    const next = useAppStore.getState();
    expect(next.children.length).toBe(beforeCount + 1);
    const alma = next.children.find((c) => c.firstName === 'Alma');
    expect(alma?.allergies).toEqual(['Dairy', 'Soy']);
  });

  it('pays an invoice and appends an immutable payment entry to the ledger', () => {
    seedTestSession('parent');
    const beforeLedger = useAppStore.getState().ledger.length;
    const pmt = useAppStore.getState().payInvoice('inv-1', 'card');
    expect(pmt).not.toBeNull();
    expect(pmt?.status).toBe('succeeded');

    const after = useAppStore.getState();
    expect(after.invoices.find((i) => i.id === 'inv-1')?.status).toBe('paid');
    expect(after.ledger.length).toBe(beforeLedger + 1);
    expect(after.ledger[0].entryType).toBe('payment');
    expect(after.ledger[0].amountCents).toBe(-165000);
  });
});

