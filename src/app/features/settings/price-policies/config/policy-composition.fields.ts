import type { DynamicFieldConfig } from '../../../../shared/form/form.types';
import { POLICY_FACTOR_KEYS } from '../data-access/price-policies.models';

/** Reusable opt-in controls; unchanged historical policies are not silently migrated. */
export const POLICY_COMPOSITION_FIELDS: readonly DynamicFieldConfig[] = [
  { key: 'combinationMode', label: 'Composición', type: 'select', defaultValue: 'KEEP', options: [
    { label: 'Conservar / histórica (acumulable por defecto)', value: 'KEEP' },
    { label: 'Acumulable', value: 'STACK' }, { label: 'Excluyente dentro del ámbito', value: 'EXCLUSIVE' },
  ], hint: 'Sin cambios conserva el modo registrado. EXCLUSIVE no excluye otros ámbitos.' },
  { key: 'factorUnit', label: 'Unidad de nuevos factores', type: 'select', defaultValue: 'MULTIPLIER', options: [
    { label: 'Multiplicador (1,05 = +5 %)', value: 'MULTIPLIER' }, { label: 'Porcentaje (5 = +5 %)', value: 'PERCENTAGE' },
  ], hint: 'Los campos vacíos conservan los factores actuales. El backend normaliza todos al migrar.' },
  ...POLICY_FACTOR_KEYS.map((key, index): DynamicFieldConfig => ({
    key: 'factor_' + key, type: 'number', label: ['Factor tarifa base', 'Factor por km', 'Factor por minuto', 'Factor tarifa mínima'][index],
    hint: 'Opcional; utiliza la unidad seleccionada.',
  })),
];
