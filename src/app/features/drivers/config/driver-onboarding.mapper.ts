import type { DynamicFormValue } from '../../../shared/form/dynamic-form-builder';
import type {
  CreateDriverProfilePayload,
  CreateVehicleOnboardingPayload,
  OnboardingUser,
  VehicleStatus,
} from '../data-access/drivers.models';
import type { CreateAdminUserPayload, UpdateAdminUserPayload } from '../../users/data-access/users.models';
import {
  asBoolean,
  asString,
  calendarTimestamp,
  emergencyContact,
  normalizeCubanPhone,
  oneOf,
  phoneControlValue,
  profileStatus,
} from './driver-profile-form.utils';

const VEHICLE_STATUSES: readonly VehicleStatus[] = ['pending_review', 'approved', 'in_service', 'rejected', 'maintenance', 'unavailable'];

/** Accept finite numbers or numeric strings emitted by existing form controls. */
function asNumber(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? number : undefined;
}

/** Create the existing driver account contract. Passwords are never logged or stored in drafts. */
export function mapDriverUserFormToCreatePayload(value: DynamicFormValue): CreateAdminUserPayload {
  return {
    user: {
      name: asString(value['name']) ?? '',
      phoneNumber: normalizeCubanPhone(value['phoneNumber']),
      userType: 'driver',
      status: 'active',
      preferredLanguage: asString(value['preferredLanguage']),
    },
    credentials: {
      authenticationMethod: 'local',
      password: typeof value['password'] === 'string' ? value['password'] : '',
    },
  };
}

/** Edit account identity only; never reactivate an existing account or silently change its password. */
export function mapDriverUserFormToUpdatePayload(value: DynamicFormValue): UpdateAdminUserPayload {
  return {
    name: asString(value['name']),
    phoneNumber: normalizeCubanPhone(value['phoneNumber']),
  };
}

/** Store only the server-confirmed account fields needed by the wizard. */
export function accountDraft(user: OnboardingUser): DynamicFormValue {
  return {
    name: user.name,
    phoneNumber: phoneControlValue(user.phoneNumber),
    profilePicture: user.profilePictureUrl ?? null,
  };
}

/** Map the existing nested vehicle contract, retaining all supported optional fields. */
export function mapVehicleStepToPayload(value: DynamicFormValue): CreateVehicleOnboardingPayload {
  return {
    vehicleTypeId: asString(value['vehicleTypeId']) ?? '',
    make: asString(value['make']) ?? '',
    model: asString(value['model']) ?? '',
    year: asNumber(value['year']) ?? new Date().getFullYear(),
    plateNumber: asString(value['plateNumber']) ?? '',
    color: asString(value['color']),
    capacity: asNumber(value['capacity']),
    isActive: asBoolean(value['isActive']) ?? true,
    status: oneOf(value['status'], VEHICLE_STATUSES) ?? 'pending_review',
    inspectionDate: calendarTimestamp(value['inspectionDate']),
    lastMaintenanceDate: calendarTimestamp(value['lastMaintenanceDate']),
    mileage: asNumber(value['mileage']),
  };
}

/** Build the existing onboarding request. Uploads are disabled until durable storage is available. */
export function mapDriverProfileStepToPayload(
  userId: string,
  profileValue: DynamicFormValue,
  vehicleValue: DynamicFormValue,
): CreateDriverProfilePayload {
  return {
    userId,
    driverLicenseNumber: asString(profileValue['driverLicenseNumber']) ?? '',
    driverLicenseExpirationDate: calendarTimestamp(profileValue['driverLicenseExpirationDate']) ?? '',
    ...profileStatus(profileValue),
    backgroundCheckDate: calendarTimestamp(profileValue['backgroundCheckDate']),
    emergencyContactInfo: emergencyContact(profileValue),
    paidPriorityUntil: calendarTimestamp(profileValue['paidPriorityUntil']),
    initialVehicle: mapVehicleStepToPayload(vehicleValue),
  };
}
