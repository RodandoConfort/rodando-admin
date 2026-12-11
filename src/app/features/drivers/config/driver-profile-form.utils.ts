import type { BackgroundCheckStatus, DriverStatus, EmergencyContactPayload } from '../data-access/drivers.models';

type FormValue = Record<string, unknown>;

/** Trim a nonempty text field without coercing arbitrary values. */
export function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Accept the booleans emitted by dynamic controls and legacy string values. */
export function asBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

/** Preserve the calendar day chosen in the local date picker, not the UTC day. */
export function calendarDay(value: unknown): string | undefined {
  let day: string;
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return undefined;
    day = [
      String(value.getFullYear()).padStart(4, '0'),
      String(value.getMonth() + 1).padStart(2, '0'),
      String(value.getDate()).padStart(2, '0'),
    ].join('-');
  } else if (typeof value === 'string') {
    const text = value.trim();
    if (!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(text) || !Number.isFinite(Date.parse(text))) {
      return undefined;
    }
    day = text.slice(0, 10);
  } else {
    return undefined;
  }
  const midnight = new Date(day + 'T00:00:00.000Z');
  return Number.isFinite(midnight.getTime()) && midnight.toISOString().slice(0, 10) === day
    ? day
    : undefined;
}

/** Convert an API date into a local Date suitable for MatNativeDateAdapter. */
export function dateControlValue(value: unknown): Date | null {
  const day = calendarDay(value);
  if (!day) return null;
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(0);
  result.setFullYear(year, month - 1, date);
  result.setHours(0, 0, 0, 0);
  return result;
}

/** A date-only selection uses the existing UTC-midnight timestamp convention. */
export function calendarTimestamp(value: unknown): string | undefined {
  const day = calendarDay(value);
  return day ? day + 'T00:00:00.000Z' : undefined;
}

/** Omit unchanged dates so an unrelated edit never rewrites a stored timestamp. */
export function changedCalendarTimestamp(value: unknown, previous: unknown): string | undefined {
  const day = calendarDay(value);
  return day && day !== calendarDay(previous) ? calendarTimestamp(day) : undefined;
}

/** Omitted means preserve; a deliberately cleared previously populated date means revoke. */
export function paidPriorityPatch(value: unknown, previous: unknown): string | null | undefined {
  if (value === null || value === '') {
    return previous == null || previous === '' ? undefined : null;
  }
  return changedCalendarTimestamp(value, previous);
}

/** Normalize Cuban local numbers and already international numbers without discarding letters. */
export function normalizeCubanPhone(value: unknown): string | undefined {
  const raw = asString(value)?.replace(/[\s()-]/g, '');
  if (!raw) return undefined;
  const phone = raw.startsWith('+')
    ? raw
    : /^53\d{8}$/.test(raw)
      ? '+' + raw
      : /^\d{8}$/.test(raw)
        ? '+53' + raw
        : '';
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : undefined;
}

/** Keep the visible +53 prefix separate from a Cuban number during editing. */
export function phoneControlValue(value: string | null | undefined): string {
  return value?.startsWith('+53') && value.length === 11 ? value.slice(3) : (value ?? '');
}

/** Select only a known enum value instead of casting arbitrary form input. */
export function oneOf<T extends string>(value: unknown, options: readonly T[]): T | undefined {
  return options.find((option) => option === value);
}

const BACKGROUND_STATUSES: readonly BackgroundCheckStatus[] = ['pending_background_check', 'approved', 'rejected'];
const DRIVER_STATUSES: readonly DriverStatus[] = ['active', 'suspended', 'on_vacation', 'pending_docs', 'deactivated'];

/** Read the explicit administrative state without implicitly activating a driver. */
export function profileStatus(value: FormValue) {
  return {
    backgroundCheckStatus: oneOf(value['backgroundCheckStatus'], BACKGROUND_STATUSES),
    driverStatus: oneOf(value['driverStatus'], DRIVER_STATUSES),
    isApproved: asBoolean(value['isApproved']),
  };
}

/** Map a complete emergency contact; blank fields are omitted, not destructive. */
export function emergencyContact(value: FormValue): EmergencyContactPayload | undefined {
  const name = asString(value['emergencyContactName']);
  const phoneNumber = normalizeCubanPhone(value['emergencyContactPhoneNumber']);
  const relationship = asString(value['emergencyContactRelationship']);
  return name && phoneNumber && relationship ? { name, phoneNumber, relationship } : undefined;
}

export type ProfileFormIssue = 'profileStatus' | 'profileDates' | 'emergencyContact';

/** Mirror database status invariants and reject incomplete contact/invalid date inputs. */
export function profileFormIssue(value: FormValue): ProfileFormIssue | null {
  const { backgroundCheckStatus, driverStatus, isApproved } = profileStatus(value);
  if (!backgroundCheckStatus || !driverStatus || isApproved === undefined ||
      (backgroundCheckStatus === 'rejected' && (driverStatus !== 'suspended' || isApproved)) ||
      (driverStatus === 'active' && !isApproved) ||
      (driverStatus === 'deactivated' && isApproved)) {
    return 'profileStatus';
  }
  if (!calendarDay(value['driverLicenseExpirationDate']) ||
      ['backgroundCheckDate', 'paidPriorityUntil'].some((key) => {
        const date = value[key];
        return date != null && date !== '' && !calendarDay(date);
      })) {
    return 'profileDates';
  }
  const hasContact = ['emergencyContactName', 'emergencyContactPhoneNumber', 'emergencyContactRelationship']
    .some((key) => Boolean(asString(value[key])));
  return hasContact && !emergencyContact(value) ? 'emergencyContact' : null;
}
