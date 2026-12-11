import { DynamicFormValue } from '../../../../shared/form/dynamic-form-builder';
import {
  CreateSystemSettingPayload,
  SystemSetting,
  SystemSettingFormValue,
  SystemSettingGroup,
  SystemSettingValueType,
  UpdateSystemSettingPayload,
} from '../data-access/system-settings.models';
import { parseSettingNumber, validateSettingValue } from '../utils/system-setting-value.utils';

/** Map API values to controls without populating a secret in the browser form. */
export function mapSystemSettingToFormValue(
  setting?: SystemSetting | null,
): SystemSettingFormValue {
  if (!setting) {
    return {
      key: '',
      group: SystemSettingGroup.GENERAL,
      valueType: SystemSettingValueType.STRING,
      valueText: '',
      valueBoolean: false,
      description: null,
      active: true,
      isPublic: false,
      isSecret: false,
    };
  }

  return {
    key: setting.key,
    group: setting.group,
    valueType: setting.valueType,
    valueText:
      setting.isSecret ? '' : setting.valueType === SystemSettingValueType.JSON
        ? JSON.stringify(setting.value ?? {}, null, 2)
        : setting.valueType === SystemSettingValueType.BOOLEAN
          ? ''
          : String(setting.value ?? ''),
    valueBoolean:
      setting.valueType === SystemSettingValueType.BOOLEAN
        ? !setting.isSecret && (setting.value === true || setting.value === 'true')
        : false,
    replaceSecretValue: false,
    description: setting.description ?? null,
    active: setting.active,
    isPublic: setting.isPublic,
    isSecret: setting.isSecret,
  };
}

/** Create a validated request, preserving explicit zero and false. */
export function mapSystemSettingFormToCreatePayload(
  formValue: DynamicFormValue,
): CreateSystemSettingPayload {
  const valueType = readValueType(formValue);
  const key = readString(formValue, 'key').trim();
  if (!key || key.length > 120) throw new Error('Introduce una clave válida.');
  assertVisibility(formValue);

  return {
    key,
    group: readGroup(formValue),
    valueType,
    value: validateSettingValue(key, valueType, parseSystemSettingValue(formValue, valueType)),
    description: normalizeNullableText(formValue['description']),
    active: readBoolean(formValue, 'active', true),
    isPublic: readBoolean(formValue, 'isPublic', false),
    isSecret: readBoolean(formValue, 'isSecret', false),
  };
}

/** Preserve masked secrets unless the administrator explicitly replaces their value. */
export function mapSystemSettingFormToUpdatePayload(
  formValue: DynamicFormValue,
  previous: SystemSetting,
): UpdateSystemSettingPayload {
  const valueType = readValueType(formValue);
  assertVisibility(formValue);
  const isSecret = readBoolean(formValue, 'isSecret', false);
  const preserveSecret = previous.isSecret && !readBoolean(formValue, 'replaceSecretValue', false);
  if (preserveSecret && (valueType !== previous.valueType || !isSecret)) {
    throw new Error('Para cambiar el tipo o quitar la protección de un secreto, proporciona un valor nuevo.');
  }
  const payload: UpdateSystemSettingPayload = {
    group: readGroup(formValue),
    valueType,
    description: normalizeNullableText(formValue['description']),
    active: readBoolean(formValue, 'active', true),
    isPublic: readBoolean(formValue, 'isPublic', false),
    isSecret,
  };
  if (!preserveSecret) {
    const next = validateSettingValue(previous.key, valueType, parseSystemSettingValue(formValue, valueType));
    if (previous.isSecret || valueType !== previous.valueType || JSON.stringify(next) !== JSON.stringify(previous.value)) {
      payload.value = next;
    }
  }
  return payload;
}

/** A secret must never be configured as public. */
function assertVisibility(formValue: DynamicFormValue): void {
  if (readBoolean(formValue, 'isPublic', false) && readBoolean(formValue, 'isSecret', false)) {
    throw new Error('Una configuración secreta no puede ser pública.');
  }
}

/** Parse the selected editor without blank numeric/JSON coercion. */

function parseSystemSettingValue(
  formValue: DynamicFormValue,
  valueType: SystemSettingValueType,
): unknown {
  const valueText = readString(formValue, 'valueText');

  if (valueType === SystemSettingValueType.STRING) {
    return valueText.trim();
  }

  if (valueType === SystemSettingValueType.NUMBER) {
    const numberValue = parseSettingNumber(valueText);

    if (numberValue === undefined) {
      throw new Error('El valor debe ser un número válido.');
    }

    return numberValue;
  }

  if (valueType === SystemSettingValueType.BOOLEAN) {
    return readBoolean(formValue, 'valueBoolean', false);
  }

  if (valueType === SystemSettingValueType.JSON) {
    try {
      const parsed: unknown = JSON.parse(valueText);

      if (
        parsed === null ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        throw new Error();
      }

      return parsed;
    } catch {
      throw new Error('El valor JSON debe ser un objeto válido.');
    }
  }

  throw new Error('Tipo de configuración no válido.');
}

function readGroup(formValue: DynamicFormValue): SystemSettingGroup {
  const value = formValue['group'];

  if (
    value === SystemSettingGroup.GENERAL ||
    value === SystemSettingGroup.PRICING ||
    value === SystemSettingGroup.COMMISSION ||
    value === SystemSettingGroup.TRIPS ||
    value === SystemSettingGroup.PAYMENTS
  ) {
    return value;
  }

  throw new Error('Selecciona un grupo válido.');
}

function readValueType(formValue: DynamicFormValue): SystemSettingValueType {
  const value = formValue['valueType'];

  if (
    value === SystemSettingValueType.STRING ||
    value === SystemSettingValueType.NUMBER ||
    value === SystemSettingValueType.BOOLEAN ||
    value === SystemSettingValueType.JSON
  ) {
    return value;
  }

  throw new Error('Selecciona un tipo de valor válido.');
}

function readString(
  formValue: DynamicFormValue,
  key: string,
  fallback = '',
): string {
  const value = formValue[key];

  return typeof value === 'string' ? value : fallback;
}

function readBoolean(
  formValue: DynamicFormValue,
  key: string,
  fallback: boolean,
): boolean {
  const value = formValue[key];

  return typeof value === 'boolean' ? value : fallback;
}

function normalizeNullableText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  return normalized ? normalized : null;
}
