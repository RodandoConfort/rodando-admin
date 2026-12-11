import { Validators } from '@angular/forms';
import type { DynamicFieldConfig, DynamicFormConfig } from '../../../../shared/form/form.types';
import type { GeographyCatalogs } from '../data-access/price-policies.models';
import { POLICY_COMPOSITION_FIELDS } from './policy-composition.fields';
import {
  PRICE_POLICY_SCOPE_OPTIONS,
  PricePolicyScopeType,
} from '../data-access/price-policies.models';

const DEFAULT_PRICE_JSON = JSON.stringify(
  {
    multiplier: 1,
    booking_fee: 0,
    fixed_surcharge: 0,
    fuel_reference_price: 180,
    fuel_sensitivity: 1,
    fuel_min_multiplier: 0.75,
    fuel_max_multiplier: 2.25,
    demand_multiplier: 1,
    demand_max_multiplier: 2.5,
  },
  null,
  2,
);

/** Typed CRUD fields; advanced JSON remains available for existing pricing conditions. */
export const PRICE_POLICY_FORM_FIELDS: readonly DynamicFieldConfig[] = [
  {
    key: 'name',
    label: 'Nombre',
    type: 'text',
    validators: [Validators.required, Validators.maxLength(140)],
    fullWidth: true,
  },
  {
    key: 'scopeType',
    label: 'Alcance',
    type: 'select',
    validators: [Validators.required],
    options: PRICE_POLICY_SCOPE_OPTIONS,
    defaultValue: PricePolicyScopeType.GLOBAL,
  },
  {
    key: 'cityId',
    label: 'ID de ciudad',
    type: 'text',
    placeholder: 'Solo si el alcance es CITY',
    fullWidth: true,
  },
  {
    key: 'zoneId',
    label: 'ID de zona',
    type: 'text',
    placeholder: 'Solo si el alcance es ZONE',
    fullWidth: true,
  },
  {
    key: 'priority',
    label: 'Prioridad',
    type: 'number',
    defaultValue: 100,
    validators: [Validators.required, Validators.min(0), Validators.max(100000)],
  },
  {
    key: 'timezone',
    label: 'Zona horaria',
    type: 'text',
    defaultValue: 'America/Havana',
    placeholder: 'America/Havana',
  },
  {
    key: 'effectiveFrom',
    label: 'Vigente desde',
    type: 'datetime',
    timeZone: 'UTC',
    clearable: true,
    fullWidth: true,
    hint: 'Opcional. Instante absoluto en UTC; la zona horaria de la política sigue controlando los horarios.',
  },
  {
    key: 'effectiveTo',
    label: 'Vigente hasta',
    type: 'datetime',
    timeZone: 'UTC',
    clearable: true,
    fullWidth: true,
    hint: 'Opcional. Dejar vacío conserva una vigencia sin fecha final.',
  },
  {
    key: 'conditionsJson',
    label: 'Condiciones JSON',
    type: 'textarea',
    rows: 8,
    fullWidth: true,
    defaultValue: '{}',
  },
  {
    key: 'priceJson',
    label: 'Precio JSON (avanzado)',
    hint: 'Para cambiar factores explícitos usa los controles de composición. No introduzcas metadatos en el JSON.',
    type: 'textarea',
    rows: 12,
    fullWidth: true,
    validators: [Validators.required],
    defaultValue: DEFAULT_PRICE_JSON,
  },
  {
    key: 'active',
    label: 'Activa',
    type: 'checkbox',
    defaultValue: true,
  },
];

/** Catalog names replace manual UUID entry. No shared component changes. */
export function buildPricePolicyFormConfig(catalogs: GeographyCatalogs, edit = false): DynamicFormConfig {
  const fields = PRICE_POLICY_FORM_FIELDS.map((field): DynamicFieldConfig => {
    if (field.key === 'cityId' || field.key === 'zoneId') {
      const rows = field.key === 'cityId' ? catalogs.cities : catalogs.zones;
      return { ...field, label: field.key === 'cityId' ? 'Ciudad' : 'Zona', type: 'select', options: [{ label: 'No aplica', value: null }, ...rows.map(row => ({ label: row.name, value: row.id }))] };
    }
    return field;
  });
  return {
    fields: [...fields, ...POLICY_COMPOSITION_FIELDS],
    submitLabel: edit ? 'Guardar cambios' : 'Crear política',
    cancelLabel: 'Cancelar',
    disableSubmitWhenInvalid: true,
  };
}
