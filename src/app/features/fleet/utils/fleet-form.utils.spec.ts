import { FormControl, FormGroup } from '@angular/forms';
import { fleetCapacityRange, fleetDate, fleetNumber, fleetNumericValidator, fleetOptionalText, fleetOptionalUrl, fleetVehicleStatus, requiredFleetNumber, retainFleetOption } from './fleet-form.utils';

describe('Fleet form contracts', () => {
  it('preserves zero and rejects blanks, boolean and non-finite input', () => {
    expect(fleetNumber('0')).toBe(0);
    for (const value of ['', ' ', false, Infinity, 'invalid']) expect(fleetNumber(value)).toBeUndefined();
  });
  it('does not silently substitute invalid required values', () => {
    expect(requiredFleetNumber('0')).toBe(0);
    expect(() => requiredFleetNumber('invalid')).toThrow();
  });
  it('retains existing inactive references without duplicating options', () => {
    const active = [{ label: 'Active', value: '1' }];
    expect(retainFleetOption(active, { label: 'Inactive', value: '2' })).toHaveSize(2);
    expect(retainFleetOption(active, active[0])).toBe(active);
  });
  it('enforces integer capacity and tariff precision', () => {
    expect(fleetNumericValidator(1, 0)(new FormControl(1.5))).not.toBeNull();
    expect(fleetNumericValidator(0, 2)(new FormControl(1.055))).not.toBeNull();
    expect(fleetNumericValidator(0, 4)(new FormControl(1.0555))).toBeNull();
  });
  it('rejects inverted capacity ranges', () => {
    const group = new FormGroup({ minCapacity: new FormControl(5), maxCapacity: new FormControl(2) });
    expect(fleetCapacityRange(group)).toEqual({ fleetCapacityRange: true });
    group.controls.maxCapacity.setValue(5);
    expect(fleetCapacityRange(group)).toBeNull();
  });
  it('distinguishes omitted optional text from explicit clearing', () => {
    expect(fleetOptionalText(undefined)).toBeUndefined();
    expect(fleetOptionalText(' ')).toBe('');
    expect(fleetOptionalUrl('')).toBeNull();
    expect(fleetOptionalUrl(null)).toBeNull();
  });
  it('serializes calendar selections and preserves existing ISO values', () => {
    expect(fleetDate(new Date(2026, 11, 12))).toBe('2026-12-12');
    expect(fleetDate('2026-12-12T00:00:00.000Z')).toBe('2026-12-12T00:00:00.000Z');
    expect(fleetDate(new Date(NaN))).toBeUndefined();
  });
  it('only accepts supported vehicle statuses', () => {
    expect(fleetVehicleStatus('in_service')).toBe('in_service');
    expect(fleetVehicleStatus('unknown')).toBeUndefined();
  });
});
