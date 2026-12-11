import { nullableIsoInstant } from '../../../../shared/form/fields/datetime-field/datetime.utils';
import { DynamicFormValue } from '../../../../shared/form/dynamic-form-builder';

import {
  CreatePricePolicyPayload,
  PricePolicy,
  PricePolicyConditions,
  PricePolicyFormValue,
  PricePolicyPrice,
  PricePolicyScopeType,
  UpdatePricePolicyPayload,
} from '../data-access/price-policies.models';
import { readComposition } from './policy-composition.mapper';
import { parseSettingNumber } from '../../system-settings/utils/system-setting-value.utils';

/** Map the persisted tariff without forwarding internal composition metadata to legacy price JSON. */
export function mapPricePolicyToFormValue(
  policy?: PricePolicy | null,
): PricePolicyFormValue | null {
  if (!policy) {
    return null;
  }

  return {
    name: policy.name,
    scopeType: policy.scopeType,
    cityId: policy.cityId,
    zoneId: policy.zoneId,
    active: policy.active,
    priority: policy.priority,
    effectiveFrom: policy.effectiveFrom,
    effectiveTo: policy.effectiveTo,
    timezone: policy.timezone,
    conditionsJson: JSON.stringify(policy.conditions ?? {}, null, 2),
    priceJson: JSON.stringify(legacyPrice(policy.price), null, 2),
    combinationMode: 'KEEP',
    factorUnit: 'MULTIPLIER',
  };
}

/** Validate the scope and opt-in composition before sending a single atomic create request. */
export function mapPricePolicyFormToCreatePayload(
  value: DynamicFormValue,
): CreatePricePolicyPayload {
  const scopeType = readScope(value);
  const cityId = normalizeNullableText(value['cityId']);
  const zoneId = normalizeNullableText(value['zoneId']);
  const name = readString(value, 'name').trim();
  const priority = readNumber(value, 'priority', 100);
  if (!name || name.length > 140 || !Number.isInteger(priority) || priority < 0 || priority > 100000) throw new Error('Nombre o prioridad no válidos.');
  if (scopeType === PricePolicyScopeType.CITY && !cityId || scopeType === PricePolicyScopeType.ZONE && !zoneId) throw new Error('Selecciona el destino del ámbito.');
  const effectiveFrom = nullableIsoInstant(value['effectiveFrom']);
  const effectiveTo = nullableIsoInstant(value['effectiveTo']);
  if (effectiveFrom && effectiveTo && Date.parse(effectiveFrom) > Date.parse(effectiveTo)) throw new Error('La fecha final debe ser igual o posterior a la inicial.');
  const composition = readComposition(value);
  const price = parseJsonObject<PricePolicyPrice>(readString(value, 'priceJson'), 'El precio debe ser un JSON válido.');
  if ('combination_mode' in price || 'factor_unit' in price) throw new Error('Utiliza los controles de composición, no los metadatos JSON.');

  return {
    name,
    scopeType,
    cityId: scopeType === PricePolicyScopeType.CITY ? cityId : null,
    zoneId: scopeType === PricePolicyScopeType.ZONE ? zoneId : null,
    active: readBoolean(value, 'active', true),
    priority,
    effectiveFrom,
    effectiveTo,
    timezone: readString(value, 'timezone', 'America/Havana').trim() || 'UTC',
    conditions: parseJsonObject<PricePolicyConditions>(
      readString(value, 'conditionsJson', '{}'),
      'Las condiciones deben ser un JSON válido.',
    ),
    price,
    ...(composition && { composition }),
  };
}

/** Omit unchanged rates; explicit changes are sent through the composition field. */
export function mapPricePolicyFormToUpdatePayload(
  value: DynamicFormValue,
  previous: PricePolicy,
): UpdatePricePolicyPayload {
  const payload: UpdatePricePolicyPayload = mapPricePolicyFormToCreatePayload(value);
  if (previous.price.factor_unit === 'MULTIPLIER' && payload.price) {
    for (const key of ['base_fare', 'per_km', 'per_minute', 'minimum_fare'] as const) {
      if (payload.price[key] !== previous.price[key]) throw new Error('Modifica los factores explícitos mediante los controles de composición, no mediante el JSON.');
    }
  }
  if (JSON.stringify(payload.price) === JSON.stringify(legacyPrice(previous.price))) delete payload.price;
  return payload;
}

/** Strip only API metadata; the backend preserves stored explicit units on ordinary edits. */
function legacyPrice(price: PricePolicyPrice): PricePolicyPrice {
  const copy = { ...price };
  delete copy.combination_mode;
  delete copy.factor_unit;
  return copy;
}

function readScope(value: DynamicFormValue): PricePolicyScopeType {
  const scope = value['scopeType'];

  if (
    scope === PricePolicyScopeType.GLOBAL ||
    scope === PricePolicyScopeType.CITY ||
    scope === PricePolicyScopeType.ZONE
  ) {
    return scope;
  }

  throw new Error('Selecciona un alcance válido.');
}

function readString(
  value: DynamicFormValue,
  key: string,
  fallback = '',
): string {
  const raw = value[key];

  return typeof raw === 'string' ? raw : fallback;
}

function readNumber(
  value: DynamicFormValue,
  key: string,
  fallback: number,
): number {
  const raw = value[key];
  if (raw === undefined) return fallback;
  const parsed = parseSettingNumber(raw);
  if (parsed === undefined) throw new Error('Introduce un número válido.');
  return parsed;
}

function readBoolean(
  value: DynamicFormValue,
  key: string,
  fallback: boolean,
): boolean {
  const raw = value[key];

  return typeof raw === 'boolean' ? raw : fallback;
}

function normalizeNullableText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  return normalized ? normalized : null;
}

function parseJsonObject<T>(
  value: string,
  errorMessage: string,
): T {
  try {
    const parsed: unknown = JSON.parse(value);

    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      throw new Error();
    }

    return parsed as T;
  } catch {
    throw new Error(errorMessage);
  }
}
