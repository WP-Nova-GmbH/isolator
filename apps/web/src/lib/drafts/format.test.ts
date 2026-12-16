import { describe, expect, it } from 'vitest';
import { blocks, bullets, compose, heading } from './format';
import { lines, prefilledAnswers, rows, text, yesNo } from './answers';
import { emptyRecords } from './kinds/fixture';

describe('the layout', () => {
  it('numbers headings and lists with a dash', () => {
    expect(heading(2, 'Sites')).toBe('2. Sites');
    expect(bullets(['Berlin', 'Hamburg'])).toEqual(['- Berlin', '- Hamburg']);
  });

  it('writes table rows as blocks, with a gap for an empty cell', () => {
    const fields = [
      { id: 'what', label: 'Exclusion', missing: 'the exclusion' },
      { id: 'why', label: 'Reason', missing: 'the reason' },
    ];
    expect(blocks([{ what: 'Payroll', why: '' }, { what: '', why: 'Outsourced' }], fields)).toEqual([
      '- Exclusion: Payroll',
      '  Reason: [[TODO: the reason]]',
      '- Exclusion: [[TODO: the exclusion]]',
      '  Reason: Outsourced',
    ]);
  });

  it('separates sections with an empty line and leaves out empty ones', () => {
    expect(compose([['1. A', 'a'], [], ['2. B', 'b']])).toBe('1. A\na\n\n2. B\nb');
  });
});

describe('reading answers', () => {
  it('trims text and treats blank as unanswered', () => {
    expect(text({ a: '  Acme  ' }, 'a')).toBe('Acme');
    expect(text({ a: '   ' }, 'a')).toBeUndefined();
    expect(text({}, 'a')).toBeUndefined();
    expect(text({ a: true }, 'a')).toBeUndefined();
  });

  it('reads lines from text or a list, without blank ones', () => {
    expect(lines({ a: 'Berlin\n\n  Hamburg \n' }, 'a')).toEqual(['Berlin', 'Hamburg']);
    expect(lines({ a: ['Berlin', ' '] }, 'a')).toEqual(['Berlin']);
    expect(lines({}, 'a')).toEqual([]);
  });

  it('drops table rows left entirely empty, and trims cells', () => {
    expect(rows({ a: [{ x: ' 1 ', y: '' }, { x: ' ', y: '' }] }, 'a')).toEqual([{ x: '1', y: '' }]);
    expect(rows({ a: 'not a table' }, 'a')).toEqual([]);
  });

  it('drops a suggested row the Member emptied, whose suggestion is no cell', () => {
    expect(rows({ a: [{ suggested: 'risks', x: ' ', y: '' }, { suggested: 'risks', x: 'kept' }] }, 'a')).toEqual([
      { suggested: 'risks', x: 'kept' },
    ]);
  });

  it('reads yes and no, and nothing else', () => {
    expect(yesNo({ a: false }, 'a')).toBe(false);
    expect(yesNo({ a: 'no' }, 'a')).toBeUndefined();
  });
});

describe('prefilled answers', () => {
  it('starts each question with what records tell, lines as text', () => {
    const records = { ...emptyRecords('Acme GmbH') };
    expect(
      prefilledAnswers(
        [
          { id: 'entities', type: 'lines', label: 'Entities', prefill: ({ records: r }) => [r.organizationName, 'Acme Services'] },
          { id: 'next', type: 'date', label: 'Next', prefill: ({ today }) => today },
          { id: 'rows', type: 'table', label: 'Rows', columns: [], prefill: () => [{ a: '1' }] },
          { id: 'empty', type: 'text', label: 'Empty', prefill: () => undefined },
          { id: 'none', type: 'yesNo', label: 'None' },
        ],
        { records, today: '2026-12-16' },
      ),
    ).toEqual({ entities: 'Acme GmbH\nAcme Services', next: '2026-12-16', rows: [{ a: '1' }] });
  });
});
