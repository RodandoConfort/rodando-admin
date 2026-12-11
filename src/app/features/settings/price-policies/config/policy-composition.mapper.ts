import { POLICY_FACTOR_KEYS, PolicyComposition, PolicyFactorKey } from '../data-access/price-policies.models';
import { parseSettingNumber } from '../../system-settings/utils/system-setting-value.utils';

/** Blank factor fields mean preserve existing values. Never infer a unit from magnitude. */
export function readComposition(value: Record<string, unknown>): PolicyComposition | undefined {
  const mode = value['combinationMode'];
  const unit = value['factorUnit'];
  const factors: Partial<Record<PolicyFactorKey, number>> = {};
  for (const key of POLICY_FACTOR_KEYS) {
    const raw = value['factor_' + key];
    if (raw === null || raw === undefined || raw === '') continue;
    const n = parseSettingNumber(raw);
    if (n === undefined || (unit !== 'PERCENTAGE' && unit !== 'MULTIPLIER')) throw new Error('Selecciona una unidad explícita y factores numéricos válidos.');
    const factor = unit === 'PERCENTAGE' ? 1 + n / 100 : n;
    if (factor < 0.01 || factor > 5) throw new Error('El factor efectivo debe estar entre 0,01 y 5.');
    factors[key] = n;
  }
  if (mode === 'KEEP' || mode === undefined || mode === null) {
    if (Object.keys(factors).length) throw new Error('Selecciona el modo de composición para cambiar los factores.');
    return undefined;
  }
  if (mode !== 'STACK' && mode !== 'EXCLUSIVE') throw new Error('Modo de composición no válido.');
  if (!Object.keys(factors).length) return { combinationMode: mode };
  if (unit !== 'MULTIPLIER' && unit !== 'PERCENTAGE') throw new Error('Unidad no válida.');
  return { combinationMode: mode, factorUnit: unit, factors };
}
