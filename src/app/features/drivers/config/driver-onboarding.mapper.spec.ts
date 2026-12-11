import type { DriverProfile } from '../data-access/drivers.models';
import {
  accountDraft,
  mapDriverProfileStepToPayload,
  mapDriverUserFormToCreatePayload,
  mapDriverUserFormToUpdatePayload,
} from './driver-onboarding.mapper';
import { mapDriverProfileToEditFormValue, mapEditDriverProfileFormToPayload } from './driver-profile-form.mapper';
import {
  calendarDay,
  calendarTimestamp,
  normalizeCubanPhone,
  paidPriorityPatch,
  profileFormIssue,
} from './driver-profile-form.utils';

/** Focused contracts for the existing Angular wizard and backend payloads. */
describe('Driver onboarding form contracts', () => {
  const profile: DriverProfile = {
    id: 'profile-id',
    userId: 'user-id',
    driverLicenseNumber: 'DEV-TEST',
    driverLicenseExpirationDate: '2099-04-30',
    driverLicensePictureUrl: 'https://example.test/historical.png',
    backgroundCheckStatus: 'approved',
    backgroundCheckDate: '2026-12-01T15:30:00.000Z',
    isApproved: true,
    driverStatus: 'active',
    paidPriorityUntil: '2099-06-30T18:45:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  it('preserves selected local calendar dates without UTC day shifts', () => {
    const day = new Date(2099, 3, 30);
    expect(calendarDay(day)).toBe('2099-04-30');
    expect(calendarTimestamp(day)).toBe('2099-04-30T00:00:00.000Z');
    expect(calendarDay('2028-02-29')).toBe('2028-02-29');
    expect(calendarDay('2026-02-29')).toBeUndefined();
    expect(calendarDay(new Date(NaN))).toBeUndefined();
  });

  it('round trips historical dates without rewriting timestamp values or pictures', () => {
    const draft = mapDriverProfileToEditFormValue(profile);
    expect(calendarDay(draft['driverLicenseExpirationDate'])).toBe('2099-04-30');
    const patch = mapEditDriverProfileFormToPayload(draft, profile);
    expect(patch.driverLicenseExpirationDate).toBeUndefined();
    expect(patch.backgroundCheckDate).toBeUndefined();
    expect(patch.paidPriorityUntil).toBeUndefined();
    expect(patch.driverLicensePictureUrl).toBeUndefined();
  });

  it('maps new Date values in edit and sends explicit null for clearing priority', () => {
    const draft = mapDriverProfileToEditFormValue(profile);
    draft['driverLicenseExpirationDate'] = new Date(2099, 4, 31);
    draft['backgroundCheckDate'] = new Date(2026, 11, 10);
    draft['paidPriorityUntil'] = null;
    const patch = mapEditDriverProfileFormToPayload(draft, profile);
    expect(patch.driverLicenseExpirationDate).toBe('2099-05-31');
    expect(patch.backgroundCheckDate).toBe('2026-12-10T00:00:00.000Z');
    expect(patch.paidPriorityUntil).toBeNull();
    expect(paidPriorityPatch(undefined, profile.paidPriorityUntil)).toBeUndefined();
    expect(paidPriorityPatch(null, null)).toBeUndefined();
    expect(paidPriorityPatch('invalid', profile.paidPriorityUntil)).toBeUndefined();
  });

  it('validates state combinations without changing approved pending documentation', () => {
    const draft = mapDriverProfileToEditFormValue(profile);
    expect(profileFormIssue(draft)).toBeNull();
    expect(profileFormIssue({ ...draft, driverStatus: 'pending_docs' })).toBeNull();
    expect(profileFormIssue({ ...draft, isApproved: false })).toBe('profileStatus');
    expect(profileFormIssue({ ...draft, backgroundCheckStatus: 'rejected' })).toBe('profileStatus');
    expect(profileFormIssue({ ...draft, driverStatus: 'deactivated' })).toBe('profileStatus');
    expect(profileFormIssue({ ...draft, driverStatus: 'suspended', isApproved: false, backgroundCheckStatus: 'rejected' })).toBeNull();
  });

  it('rejects incomplete emergency contacts and impossible dates', () => {
    const draft = mapDriverProfileToEditFormValue(profile);
    expect(profileFormIssue({ ...draft, emergencyContactName: 'Synthetic' })).toBe('emergencyContact');
    expect(profileFormIssue({ ...draft, paidPriorityUntil: '2026-02-30' })).toBe('profileDates');
  });

  it('normalizes exact Cuban numbers and does not drop invalid characters', () => {
    expect(normalizeCubanPhone('50000000')).toBe('+5350000000');
    expect(normalizeCubanPhone('+53 50000000')).toBe('+5350000000');
    expect(normalizeCubanPhone('5350000000')).toBe('+5350000000');
    expect(normalizeCubanPhone('50000abc')).toBeUndefined();
  });

  it('never stores the password in the wizard draft or changes account role/status', () => {
    const value = { name: 'Synthetic driver', phoneNumber: '50000000', password: ' synthetic-password ' };
    const request = mapDriverUserFormToCreatePayload(value);
    expect(request.credentials.password).toBe(value.password);
    expect(request.user.userType).toBe('driver');
    expect(request.user.profilePictureUrl).toBeUndefined();
    const draft = accountDraft({ id: 'user-id', name: value.name, phoneNumber: request.user.phoneNumber });
    expect(draft['password']).toBeUndefined();
    expect(draft['phoneNumber']).toBe('50000000');
    expect(mapDriverUserFormToUpdatePayload(value)).toEqual({ name: value.name, phoneNumber: '+5350000000' });
  });

  it('preserves the nested onboarding contract while omitting unsupported photo uploads', () => {
    const draft = mapDriverProfileToEditFormValue(profile);
    const request = mapDriverProfileStepToPayload('user-id', {
      ...draft, driverLicensePictureUrl: 'blob:local-preview',
      emergencyContactName: 'Synthetic contact', emergencyContactPhoneNumber: '50000001', emergencyContactRelationship: 'Familiar',
    }, {
      vehicleTypeId: 'vehicle-type-id', make: 'Test', model: 'Car', year: 2025,
      plateNumber: 'DEVTEST', capacity: 4, status: 'pending_review', isActive: true,
    });
    expect(request.userId).toBe('user-id');
    expect(request.driverLicenseExpirationDate).toBe('2099-04-30T00:00:00.000Z');
    expect(request.driverLicensePictureUrl).toBeUndefined();
    expect(request.emergencyContactInfo?.phoneNumber).toBe('+5350000001');
    expect(request.initialVehicle?.status).toBe('pending_review');
    expect(request.initialVehicle?.capacity).toBe(4);
  });
});
