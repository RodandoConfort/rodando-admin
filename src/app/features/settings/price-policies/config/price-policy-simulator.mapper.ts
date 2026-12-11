import { orderedRoute } from '../../../../shared/components/map-point-picker/map-point-picker.models';
import type { MapRouteSelection } from '../../../../shared/components/map-point-picker/map-point-picker.models';
import { nullableIsoInstant } from '../../../../shared/form/fields/datetime-field/datetime.utils';
import type { DynamicFormValue } from '../../../../shared/form/dynamic-form-builder';
import type { PricePreviewRequest, PriceScenarioRequest, PreviewPoint } from '../data-access/price-policies.models';
import { parseSettingNumber } from '../../system-settings/utils/system-setting-value.utils';
import { readComposition } from './policy-composition.mapper';

/** Explicit blank detection avoids fabricating coordinates or runtime factors. */
function number(value: unknown, min: number, max: number): number {
  const n = parseSettingNumber(value);
  if (n === undefined || n < min || n > max) throw new Error('Valor numérico fuera de rango.');
  return n;
}
function optionalNumber(value: unknown, min: number, max: number): number | undefined {
  return value === null || value === undefined || value === '' ? undefined : number(value, min, max);
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Selecciona una categoría y clase de servicio válidas.');
  return value;
}
function point(value: unknown): PreviewPoint {
  if (!value || typeof value !== 'object' || !('lat' in value) || !('lng' in value)) throw new Error('Cada parada requiere lat y lng.');
  return { lat: number(value.lat, -90, 90), lng: number(value.lng, -180, 180) };
}

/** Map the exact preview DTO, with destination last and no currency override. */
export function mapPricePreviewRequest(value: DynamicFormValue, route?: MapRouteSelection): PricePreviewRequest {
  if (route) return { vehicleCategoryId: id(value['vehicleCategoryId']), serviceClassId: id(value['serviceClassId']), ...orderedRoute(route) };
  // Retain compatibility for callers using the original coordinate mapper.
  const raw = value['intermediateStops'];
  let stops: PreviewPoint[] = [];
  if (typeof raw === 'string' && raw.trim()) {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Las paradas deben ser una lista JSON.');
    stops = parsed.map(point);
  }
  return {
    vehicleCategoryId: id(value['vehicleCategoryId']),
    serviceClassId: id(value['serviceClassId']),
    pickup: point({ lat: value['pickupLat'], lng: value['pickupLng'] }),
    stops: [...stops, point({ lat: value['destinationLat'], lng: value['destinationLng'] })],
  };
}

/** Scenario-only inputs never leak into the ordinary passenger-compatible request. */
export function mapPriceScenarioRequest(value: DynamicFormValue, route?: MapRouteSelection): PriceScenarioRequest {
  const request: PriceScenarioRequest = mapPricePreviewRequest(value, route);
  const at = nullableIsoInstant(value['at']);
  if (at) request.at = new Date(at).toISOString();
  const fuel = optionalNumber(value['fuelPrice'], 0.01, 1000000);
  const demand = optionalNumber(value['demandMultiplier'], 0.5, 5);
  const surge = optionalNumber(value['surgeMultiplier'], 0.5, 5);
  if (fuel !== undefined) request.fuelPrice = fuel;
  if (demand !== undefined) request.demandMultiplier = demand;
  if (surge !== undefined) request.surgeMultiplier = surge;
  const distance = optionalNumber(value['distanceKm'], 0, 20000);
  const duration = optionalNumber(value['durationMin'], 0, 1000000);
  const extras = optionalNumber(value['extrasTotal'], 0, 1000000);
  if (distance !== undefined) request.distanceKm = distance;
  if (duration !== undefined) request.durationMin = duration;
  if (extras !== undefined) request.extrasTotal = extras;
  const composition = readComposition(value);
  if (composition) {
    if (typeof value['policyId'] !== 'string' || !value['policyId']) throw new Error('Selecciona la política que deseas modificar.');
    request.policyOverride = { policyId: value['policyId'], composition };
  } else if (value['policyId']) {
    throw new Error('Selecciona una composición explícita para la política hipotética.');
  }
  return request;
}
