import { ValidatorFn } from '@angular/forms';

/** Parse only finite numeric input; never coerce blank values or booleans. */
export function fleetNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Match the integer/decimal precision enforced by the fleet API. */
export function fleetNumericValidator(min: number, decimals: number): ValidatorFn {
  return (control) => {
    if (control.value == null || control.value === '') return null;
    const n = fleetNumber(control.value);
    if (n === undefined || n < min) return { fleetNumber: true };
    const scaled = n * 10 ** decimals;
    return Math.abs(scaled - Math.round(scaled)) <= 1e-7 ? null : { fleetNumber: true };
  };
}

/** Required values must never silently fall back to a different fare or capacity. */
export function requiredFleetNumber(value: unknown): number {
  const number = fleetNumber(value);
  if (number === undefined) throw new Error('Invalid required fleet number');
  return number;
}

/** Preserve selected existing references even if they are not in the active catalog. */
export function retainFleetOption<T extends { label: string; value: string }>(
  options: readonly T[], existing: T | undefined,
): readonly T[] {
  return existing && !options.some((option) => option.value === existing.value) ? [...options, existing] : options;
}

/** Reject inverted passenger capacity ranges before a request is sent. */
export const fleetCapacityRange: ValidatorFn = (control) => {
  const min = fleetNumber(control.get('minCapacity')?.value);
  const max = fleetNumber(control.get('maxCapacity')?.value);
  return min !== undefined && max !== undefined && min > max ? { fleetCapacityRange: true } : null;
};

/** Preserve absence, but allow explicitly blank optional text to be cleared. */
export function fleetOptionalText(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() : undefined;
}

/** Nullable URL fields must use null instead of an invalid empty URL. */
export function fleetOptionalUrl(value: unknown): string | null | undefined {
  return value === null ? null : typeof value === 'string' ? value.trim() || null : undefined;
}

/** Serialize a calendar selection without UTC shifting its local calendar day. */
export function fleetDate(value: unknown): string | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return [String(value.getFullYear()).padStart(4, '0'), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-');
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) && Number.isFinite(Date.parse(value))) return value;
  return undefined;
}

/** Use the existing enum contract instead of an unchecked type assertion. */
export function fleetVehicleStatus(value: unknown): 'pending_review' | 'approved' | 'in_service' | 'rejected' | 'maintenance' | 'unavailable' | undefined {
  switch (value) {
    case 'pending_review': case 'approved': case 'in_service': case 'rejected': case 'maintenance': case 'unavailable': return value;
    default: return undefined;
  }
}
