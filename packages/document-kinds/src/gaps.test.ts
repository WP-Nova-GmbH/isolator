import { describe, expect, it } from 'vitest';
import { GAP_MARKER, countGaps } from './index.ts';

describe('countGaps', () => {
  it('finds none in ordinary text', () => {
    expect(countGaps('')).toBe(0);
    expect(countGaps('1. Scope\nThe ISMS covers the Berlin office. TODO: nothing here [[ ]]')).toBe(0);
  });

  it('counts every marker, in English and in German', () => {
    expect(countGaps('[[TODO: who leads the ISMS]]')).toBe(1);
    expect(
      countGaps('Sites: [[TODO: sites]]\nLeitung: [[TODO: Wer leitet das ISMS]] [[TODO: Datum]]'),
    ).toBe(3);
  });

  it('counts a marker whose closing brackets were deleted', () => {
    expect(countGaps(`${GAP_MARKER} who leads the ISMS`)).toBe(1);
  });
});
