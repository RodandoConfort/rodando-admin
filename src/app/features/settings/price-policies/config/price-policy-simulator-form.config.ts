import { Validators } from '@angular/forms';
import type { DynamicFieldConfig, DynamicFormConfig } from '../../../../shared/form/form.types';
import type { PreviewCatalogs } from '../data-access/price-policies.models';
import { POLICY_COMPOSITION_FIELDS } from './policy-composition.fields';

/** The request contains coordinates and catalog identifiers, never invented rates. */
export function buildPricePolicySimulatorFormConfig(catalogs: PreviewCatalogs, scenario: boolean): DynamicFormConfig {
  const coordinate = (key: string, label: string, limit: number): DynamicFieldConfig => ({
    key, label, type: 'number', validators: [Validators.required, Validators.min(-limit), Validators.max(limit)],
  });
  const fields: DynamicFieldConfig[] = [
    { key: 'vehicleCategoryId', label: 'Categoría de vehículo', type: 'select', validators: [Validators.required], options: catalogs.categories.map(row => ({ label: row.name, value: row.id })) },
    { key: 'serviceClassId', label: 'Clase de servicio', type: 'select', validators: [Validators.required], options: catalogs.classes.map(row => ({ label: row.name, value: row.id })) },
    coordinate('pickupLat', 'Latitud origen', 90), coordinate('pickupLng', 'Longitud origen', 180),
    coordinate('destinationLat', 'Latitud destino', 90), coordinate('destinationLng', 'Longitud destino', 180),
    { key: 'intermediateStops', label: 'Paradas intermedias (JSON opcional)', type: 'textarea', fullWidth: true, rows: 2, hint: 'Lista de objetos lat/lng en orden de visita. La última parada es el destino.' },
  ];
  if (scenario) fields.push(
    { key: 'at', label: 'Fecha y hora de evaluación (ISO 8601)', type: 'text', hint: 'Ej. 2027-01-01T18:00:00-05:00. Vacío = ahora.' },
    { key: 'fuelPrice', label: 'Combustible hipotético', type: 'number', validators: [Validators.min(0.01), Validators.max(1000000)] },
    { key: 'demandMultiplier', label: 'Demanda hipotética', type: 'number', validators: [Validators.min(0.5), Validators.max(5)], hint: 'Vacío = configuración vigente. 1 explícito fuerza demanda neutra.' },
    { key: 'surgeMultiplier', label: 'Surge hipotético', type: 'number', validators: [Validators.min(0.5), Validators.max(5)] },
    { key: 'distanceKm', label: 'Distancia hipotética (km)', type: 'number', validators: [Validators.min(0), Validators.max(20000)], hint: 'Vacío = distancia calculada entre las coordenadas.' },
    { key: 'durationMin', label: 'Duración hipotética (min)', type: 'number', validators: [Validators.min(0), Validators.max(1000000)], hint: 'Vacío = distancia y velocidad efectiva.' },
    { key: 'extrasTotal', label: 'Extras hipotéticos', type: 'number', validators: [Validators.min(0), Validators.max(1000000)], hint: 'No genera cargos reales ni recargos automáticos por espera.' },
    { key: 'policyId', label: 'Política aplicable a modificar (opcional)', type: 'select', options: [{ label: 'Ninguna', value: null }, ...catalogs.policies.map(row => ({ label: row.name + ' · ' + row.scopeType, value: row.id }))] },
    ...POLICY_COMPOSITION_FIELDS,
  );
  return { fields, submitLabel: 'Simular precio', submitLoadingLabel: 'Calculando...', cancelLabel: 'Limpiar resultado', disableSubmitWhenInvalid: true };
}
