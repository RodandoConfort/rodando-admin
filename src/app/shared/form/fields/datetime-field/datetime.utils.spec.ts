import { nullableIsoInstant, wallMinuteAt, wallMinuteToIso } from './datetime.utils';

describe('datetime calendar contract', () => {
  it('converts historical Havana winter and summer clocks independently of browser zone', () => {
    expect(wallMinuteToIso({ year: 2024, month: 1, day: 1, hour: 18, minute: 30 }, 'America/Havana')).toBe('2024-01-01T23:30:00.000Z');
    expect(wallMinuteToIso({ year: 2024, month: 7, day: 1, hour: 18, minute: 30 }, 'America/Havana')).toBe('2024-07-01T22:30:00.000Z');
  });
  it('preserves existing seconds, milliseconds and repeated-hour instants', () => {
    const previous = '2027-11-07T05:30:59.321Z';
    expect(wallMinuteToIso(wallMinuteAt(previous, 'America/New_York'), 'America/New_York', previous)).toBe(previous);
    const second = '2027-11-07T06:30:59.321Z';
    expect(wallMinuteToIso(wallMinuteAt(second, 'America/New_York'), 'America/New_York', second)).toBe(second);
  });
  it('rejects a spring-forward gap and chooses the earlier repeated hour', () => {
    expect(() => wallMinuteToIso({ year: 2027, month: 3, day: 14, hour: 2, minute: 30 }, 'America/New_York')).toThrow();
    expect(wallMinuteToIso({ year: 2027, month: 11, day: 7, hour: 1, minute: 30 }, 'America/New_York')).toBe('2027-11-07T05:30:00.000Z');
  });
  it('keeps UTC and explicit null semantics, rejects unqualified dates', () => {
    expect(wallMinuteToIso({ year: 2027, month: 1, day: 1, hour: 0, minute: 0 }, 'UTC')).toBe('2027-01-01T00:00:00.000Z');
    expect(nullableIsoInstant(null)).toBeNull();
    expect(nullableIsoInstant('2027-01-01T00:00:00.000Z')).toBe('2027-01-01T00:00:00.000Z');
    expect(() => nullableIsoInstant('2027-01-01')).toThrow();
  });
});
