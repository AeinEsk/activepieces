// @vitest-environment jsdom
import { FieldType, TableV2FieldResponse, TableV2Record, TableV2SortOrder } from '@activepieces/shared';
import { describe, expect, it } from 'vitest';

import { tableV2GridColumns } from '@/features/tables-v2/components/table-v2-grid-columns';
import { tablesV2RecordPages } from '@/features/tables-v2/hooks/tables-v2-record-hooks';

describe('tablesV2RecordPages', () => {
  it('applyCellChanges copies the changed record and keeps the others', () => {
    const recordPages = frozenRecordPages();
    const [first, second] = recordPages.pages[0].data;

    const result = tablesV2RecordPages.applyCellChanges({
      recordPages,
      changes: [{ rowId: 'r1', columnId: 'amount', previousValue: 1, newValue: 5 }],
      pickValue: (change) => change.newValue,
    });

    const [newFirst, newSecond] = result.pages[0].data;
    expect(newFirst).not.toBe(first);
    expect(newFirst.fields).toEqual({ amount: 5 });
    expect(newSecond).toBe(second);
  });

  it('withRecordsAtEnd, filterOutRecords and moveEditedRecords keep every record object they do not change', () => {
    const recordPages = frozenRecordPages();
    const [first, second] = recordPages.pages[0].data;
    const added = deepFreeze(record({ id: 'r3', amount: 3 }));

    const withAdded = tablesV2RecordPages.withRecordsAtEnd({ recordPages, records: [added] });
    const filtered = tablesV2RecordPages.filterOutRecords({ recordPages, recordIds: new Set(['r1']) });
    const moved = tablesV2RecordPages.moveEditedRecords({
      recordPages,
      editedRecordIds: new Set(['r1']),
      sort: [{ fieldExternalId: 'amount', order: TableV2SortOrder.DESC }],
      fields: [amountField()],
    });

    expect(withAdded.pages[0].data).toEqual([first, second, added]);
    expect(withAdded.pages[0].data[0]).toBe(first);
    expect(filtered.pages[0].data).toHaveLength(1);
    expect(filtered.pages[0].data[0]).toBe(second);
    expect(moved.pages[0].data[0]).toBe(second);
    expect(moved.pages[0].data[1]).toBe(first);
  });

  it('toGridRow gives the same row for the same record object and a new row for an edited copy', () => {
    const recordPages = frozenRecordPages();
    const [first] = recordPages.pages[0].data;
    const row = tableV2GridColumns.toGridRow(first);

    const edited = tablesV2RecordPages.applyCellChanges({
      recordPages,
      changes: [{ rowId: 'r1', columnId: 'amount', previousValue: 1, newValue: 5 }],
      pickValue: (change) => change.newValue,
    }).pages[0].data[0];

    expect(tableV2GridColumns.toGridRow(first)).toBe(row);
    expect(tableV2GridColumns.toGridRow(edited)).not.toBe(row);
    expect(tableV2GridColumns.toGridRow(edited).amount).toBe(5);
  });
});

function frozenRecordPages() {
  return deepFreeze({
    pages: [{ data: [record({ id: 'r1', amount: 1 }), record({ id: 'r2', amount: 2 })], next: null, previous: null }],
    pageParams: [undefined],
  });
}

function record({ id, amount }: { id: string; amount: number }): TableV2Record {
  return { id, created: '2026-12-07T00:00:00.000Z', updated: '2026-12-07T00:00:00.000Z', fields: { amount } };
}

function amountField(): TableV2FieldResponse {
  return {
    id: 'f1',
    created: '2026-12-07T00:00:00.000Z',
    updated: '2026-12-07T00:00:00.000Z',
    tableId: 't1',
    externalId: 'amount',
    name: 'Amount',
    type: FieldType.NUMBER,
    description: null,
    position: 0,
  };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
