import type { DynamicFormValue } from '../../../shared/form/dynamic-form-builder';
import type { DriverProfile, UpdateDriverProfilePayload } from '../data-access/drivers.models';
import {
  asString,
  calendarDay,
  changedCalendarTimestamp,
  dateControlValue,
  emergencyContact,
  paidPriorityPatch,
  phoneControlValue,
  profileStatus,
} from './driver-profile-form.utils';

/** Populate date controls in local calendar time and retain the existing photo preview. */
export function mapDriverProfileToEditFormValue(profile: DriverProfile): DynamicFormValue {
  return {
    driverLicenseNumber: profile.driverLicenseNumber,
    driverLicenseExpirationDate: dateControlValue(profile.driverLicenseExpirationDate),
    driverLicensePictureUrl: profile.driverLicensePictureUrl ?? null,
    backgroundCheckStatus: profile.backgroundCheckStatus,
    backgroundCheckDate: dateControlValue(profile.backgroundCheckDate),
    isApproved: profile.isApproved,
    driverStatus: profile.driverStatus,
    paidPriorityUntil: dateControlValue(profile.paidPriorityUntil),
    emergencyContactName: profile.emergencyContactInfo?.name ?? '',
    emergencyContactPhoneNumber: phoneControlValue(profile.emergencyContactInfo?.phoneNumber),
    emergencyContactRelationship: profile.emergencyContactInfo?.relationship ?? '',
  };
}

/**
 * Patch only changed calendar dates; preserve historical timestamps and photos.
 * Explicitly clearing a previously set paid-priority date sends null.
 */
export function mapEditDriverProfileFormToPayload(
  value: DynamicFormValue,
  previous: DriverProfile,
): UpdateDriverProfilePayload {
  const expiry = calendarDay(value['driverLicenseExpirationDate']);
  return {
    driverLicenseNumber: asString(value['driverLicenseNumber']),
    driverLicenseExpirationDate: expiry !== calendarDay(previous.driverLicenseExpirationDate) ? expiry : undefined,
    ...profileStatus(value),
    backgroundCheckDate: changedCalendarTimestamp(value['backgroundCheckDate'], previous.backgroundCheckDate),
    paidPriorityUntil: paidPriorityPatch(value['paidPriorityUntil'], previous.paidPriorityUntil),
    emergencyContactInfo: emergencyContact(value),
  };
}
