import { SystemSettingKey, SystemSettingValueType } from '../data-access/system-settings.models';

/** Parse finite numeric inputs without treating blank strings as zero. */
export function parseSettingNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

const NUMERIC_RANGES: Partial<Record<SystemSettingKey, readonly [number, number]>> = {
  [SystemSettingKey.PRICING_FUEL_CURRENT_PRICE]: [0.01, 1_000_000],
  [SystemSettingKey.PRICING_DEMAND_DEFAULT_MULTIPLIER]: [0.5, 5],
  [SystemSettingKey.PRICING_SURGE_DEFAULT_MULTIPLIER]: [0.5, 5],
  [SystemSettingKey.TRIPS_ESTIMATED_SPEED_KMPH]: [1, 200],
  [SystemSettingKey.PLATFORM_COMMISSION_PERCENT]: [0, 100],
  [SystemSettingKey.PLATFORM_COMMISSION_FIXED]: [0, 1_000_000],
  [SystemSettingKey.PLATFORM_COMMISSION_MIN]: [0, 1_000_000],
  [SystemSettingKey.PLATFORM_COMMISSION_MAX]: [0, 1_000_000],
};

/** Mirror the backend constraints for built-in keys; custom keys remain supported. */
export function validateSettingValue(key: string, type: SystemSettingValueType, value: unknown): unknown {
  if (key === SystemSettingKey.PRICING_DEFAULT_CURRENCY) {
    if (type !== SystemSettingValueType.STRING || typeof value !== 'string' || !/^[A-Za-z]{3}$/.test(value)) {
      throw new Error('La moneda debe ser un código de tres letras (por ejemplo, CUP).');
    }
    return value.toUpperCase();
  }
  const range = Object.entries(NUMERIC_RANGES).find(([known]) => known === key)?.[1];
  if (range && (type !== SystemSettingValueType.NUMBER || typeof value !== 'number' || !Number.isFinite(value) || value < range[0] || value > range[1])) {
    throw new Error(`La configuración requiere un número entre ${range[0]} y ${range[1]}.`);
  }
  return value;
}

/** Describe the existing runtime fallback, without changing business rules. */
export function settingEffectHint(key: string): string {
  if (key === SystemSettingKey.PLATFORM_COMMISSION_PERCENT) return 'Porcentaje de comisión (0–100). Al desactivar se usa el valor predeterminado del servidor (15 %). Para comisión cero, configura 0 y revisa también el fijo y el mínimo.';
  if (key === SystemSettingKey.PLATFORM_COMMISSION_MAX) return '0 significa sin límite máximo. Si el máximo es menor que el mínimo, prevalece el máximo.';
  if (key === SystemSettingKey.PRICING_DEFAULT_CURRENCY) return 'Código de tres letras. Cambiarlo no convierte saldos ni importes históricos.';
  return 'Las claves integradas inactivas usan sus valores predeterminados. Las modificaciones no recalculan liquidaciones históricas.';
}
