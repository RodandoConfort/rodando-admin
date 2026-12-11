import { Validators, type ValidatorFn } from '@angular/forms';
import type { DynamicFieldConfig, DynamicFormConfig } from '../../../../shared/form/form.types';
import {
  SYSTEM_SETTING_GROUP_OPTIONS,
  SYSTEM_SETTING_VALUE_TYPE_OPTIONS,
  SystemSettingGroup,
  SystemSettingValueType,
  type SystemSetting,
} from '../data-access/system-settings.models';
import { mapSystemSettingFormToCreatePayload, mapSystemSettingFormToUpdatePayload } from './system-settings-form.mapper';
import { settingEffectHint } from '../utils/system-setting-value.utils';

/** Typed fields using the DynamicFormBuilder validator contract. */
export const SYSTEM_SETTING_FORM_FIELDS: readonly DynamicFieldConfig[] = [
  { key: 'key', label: 'Clave', type: 'text', placeholder: 'pricing.fuel.current_price', validators: [Validators.required, Validators.maxLength(120)], fullWidth: true },
  { key: 'group', label: 'Grupo', type: 'select', validators: [Validators.required], options: SYSTEM_SETTING_GROUP_OPTIONS, defaultValue: SystemSettingGroup.GENERAL },
  { key: 'valueType', label: 'Tipo de valor', type: 'select', validators: [Validators.required], options: SYSTEM_SETTING_VALUE_TYPE_OPTIONS, defaultValue: SystemSettingValueType.STRING },
  { key: 'valueText', label: 'Valor', type: 'textarea', rows: 6, fullWidth: true, hint: 'Para texto, número o un objeto JSON. Para booleanos utiliza la casilla inferior.', placeholder: 'Ej. 15 o { "enabled": true }' },
  { key: 'valueBoolean', label: 'Valor booleano', type: 'checkbox', defaultValue: false, hint: 'Solo se utiliza si el tipo es Booleano.' },
  { key: 'description', label: 'Descripción', type: 'textarea', rows: 3, validators: [Validators.maxLength(300)], fullWidth: true },
  { key: 'active', label: 'Activo', type: 'checkbox', defaultValue: true },
  { key: 'isPublic', label: 'Público', type: 'checkbox', defaultValue: false },
  { key: 'isSecret', label: 'Secreto', type: 'checkbox', defaultValue: false, hint: 'El valor secreto no se devuelve en las respuestas. No es un almacén cifrado de credenciales.' },
];

/** Validate via the same mapper used for submission, without side effects. */
function validateForm(previous?: SystemSetting): ValidatorFn {
  return (control) => {
    const value: unknown = control.getRawValue();
    if (!value || typeof value !== 'object') return { settingValue: true };
    try {
      if (previous) mapSystemSettingFormToUpdatePayload(value as Record<string, unknown>, previous);
      else mapSystemSettingFormToCreatePayload(value as Record<string, unknown>);
      return null;
    } catch {
      return { settingValue: true };
    }
  };
}

/** Creation form with actual Angular validators. */
export const CREATE_SYSTEM_SETTING_FORM_CONFIG: DynamicFormConfig = {
  fields: SYSTEM_SETTING_FORM_FIELDS,
  formValidators: [validateForm()],
  formErrorMessages: { settingValue: 'Revisa el valor, su tipo y las opciones de visibilidad.' },
  submitLabel: 'Crear configuración',
  cancelLabel: 'Cancelar',
};

/** Keep existing masked values unless the administrator explicitly opts to replace one. */
export function buildEditSystemSettingFormConfig(previous: SystemSetting): DynamicFormConfig {
  const fields: DynamicFieldConfig[] = SYSTEM_SETTING_FORM_FIELDS.map((field) => {
    if (field.key === 'key') return { ...field, disabled: true };
    if (field.key === 'valueText') return { ...field, hint: previous.isSecret ? 'Valor oculto. Marca Reemplazar valor secreto si deseas modificarlo.' : settingEffectHint(previous.key) };
    return field;
  });
  if (previous.isSecret) fields.splice(3, 0, { key: 'replaceSecretValue', label: 'Reemplazar valor secreto', type: 'checkbox', defaultValue: false, fullWidth: true, hint: 'Sin marcar, el valor almacenado se conserva. Para hacerlo no secreto debes proporcionar un valor nuevo.' });
  return {
    fields,
    formValidators: [validateForm(previous)],
    formErrorMessages: { settingValue: 'Revisa el valor, su tipo y las opciones de visibilidad. Si deseas reemplazar un secreto, marca la casilla correspondiente.' },
    submitLabel: 'Guardar cambios',
    cancelLabel: 'Cancelar',
  };
}
