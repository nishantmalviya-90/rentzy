import { describe, expect, it } from 'vitest';
import { addDays, countDays, nextWeekend, rangeText, rupees } from './format.ts';

describe('format', () => {
  it('writes rupees the Indian way', () => expect(rupees(165000)).toBe('₹1,65,000'));
  it('counts both ends of a rental', () => expect(countDays('2026-12-30', '2027-01-02')).toBe(4));
  it('moves over the end of a year', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'));
  it('finds the next Saturday and Sunday', () => {
    expect(nextWeekend('2026-12-31')).toEqual({ start: '2027-01-02', end: '2027-01-03' });
    expect(nextWeekend('2027-01-03')).toEqual({ start: '2027-01-09', end: '2027-01-10' });
  });
  it('shows one day without repeating it', () => expect(rangeText('2026-12-31', '2026-12-31')).toBe('31 Dec'));
});
