import type { ValidatorFn } from '@angular/forms';
import { profileFormIssue } from './driver-profile-form.utils';

/** Feature-local validation, compatible with the existing DynamicForm builder. */
export const validateDriverProfileForm: ValidatorFn = (control) => {
  const value: unknown = control.getRawValue();
  if (typeof value !== 'object' || value === null) return { profileStatus: true };
  const issue = profileFormIssue(value as Record<string, unknown>);
  return issue ? { [issue]: true } : null;
};

export const DRIVER_PROFILE_FORM_ERRORS = {
  profileStatus: 'Revisa aprobación y estado: activo requiere aprobación; rechazado requiere suspendido y sin aprobar; desactivado no puede estar aprobado.',
  profileDates: 'Selecciona fechas válidas.',
  emergencyContact: 'Completa nombre, teléfono válido y relación del contacto de emergencia.',
};
