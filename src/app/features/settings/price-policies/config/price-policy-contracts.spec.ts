import { readComposition } from './policy-composition.mapper';
import { mapPricePreviewRequest, mapPriceScenarioRequest } from './price-policy-simulator.mapper';
import { mapPricePolicyToFormValue, mapPricePolicyFormToCreatePayload, mapPricePolicyFormToUpdatePayload } from './price-policies-form.mapper';
import { PricePolicy, PricePolicyScopeType } from '../data-access/price-policies.models';

/** Contract tests for the admin mapper; no fake local quote is produced. */
describe('Price policy integration contracts', () => {
  const route = { vehicleCategoryId: 'category', serviceClassId: 'service', pickupLat: 23.1, pickupLng: -82.3, destinationLat: 23.2, destinationLng: -82.4 };
  const existing: PricePolicy = { id: 'policy', name: 'Test', scopeType: PricePolicyScopeType.GLOBAL, cityId: null, zoneId: null, active: true, priority: 100, effectiveFrom: null, effectiveTo: null, timezone: 'America/Havana', conditions: {}, price: { base_fare: 5, factor_unit: 'MULTIPLIER', combination_mode: 'EXCLUSIVE' }, updatedBy: null };
  it('keeps real requests free of scenario overrides and currency defaults', () => {
    expect(mapPricePreviewRequest({ ...route, fuelPrice: 300, distanceKm: 50 })).toEqual({
      vehicleCategoryId: 'category', serviceClassId: 'service', pickup: { lat: 23.1, lng: -82.3 }, stops: [{ lat: 23.2, lng: -82.4 }],
    });
  });
  it('validates coordinates and preserves ordered intermediate stops', () => {
    expect(mapPricePreviewRequest({ ...route, intermediateStops: '[{"lat":23.15,"lng":-82.35}]' }).stops.length).toBe(2);
    for (const pickupLat of [null, '', false, 91, NaN]) expect(() => mapPricePreviewRequest({ ...route, pickupLat })).toThrow();
    expect(() => mapPricePreviewRequest({ ...route, intermediateStops: '{}' })).toThrow();
  });
  it('preserves explicit scenario zero, neutral demand and timestamp offset', () => {
    const scenario = mapPriceScenarioRequest({ ...route, at: '2027-01-01T18:00:00-05:00', demandMultiplier: 1, distanceKm: 0, durationMin: 0, extrasTotal: 0 });
    expect(scenario.at).toBe('2027-01-01T23:00:00.000Z');
    expect(scenario.demandMultiplier).toBe(1);
    expect(scenario.distanceKm).toBe(0);
    expect(scenario.durationMin).toBe(0);
    expect(scenario.extrasTotal).toBe(0);
    expect(scenario.fuelPrice).toBeUndefined();
    expect(() => mapPriceScenarioRequest({ ...route, at: '2027-01-01T18:00:00' })).toThrow();
  });
  it('supports explicit factors without reinterpreting five', () => {
    expect(readComposition({ combinationMode: 'STACK', factorUnit: 'MULTIPLIER', factor_base_fare: 5 })).toEqual({ combinationMode: 'STACK', factorUnit: 'MULTIPLIER', factors: { base_fare: 5 } });
    expect(readComposition({ combinationMode: 'EXCLUSIVE', factorUnit: 'PERCENTAGE', factor_base_fare: 0 })).toEqual({ combinationMode: 'EXCLUSIVE', factorUnit: 'PERCENTAGE', factors: { base_fare: 0 } });
    expect(readComposition({ combinationMode: 'KEEP' })).toBeUndefined();
    expect(() => readComposition({ combinationMode: 'STACK', factorUnit: 'MULTIPLIER', factor_base_fare: 5.01 })).toThrow();
  });
  it('does not resubmit explicit price metadata when editing only the name', () => {
    const draft = mapPricePolicyToFormValue(existing)!;
    const patch = mapPricePolicyFormToUpdatePayload({ ...draft, name: 'New name' }, existing);
    expect(patch.price).toBeUndefined();
    expect(patch.composition).toBeUndefined();
    expect(patch.name).toBe('New name');
    expect(() => mapPricePolicyFormToUpdatePayload({ ...draft, priceJson: '{"base_fare":1.05}' }, existing)).toThrow();
  });
  it('sends atomic composition with a create or update request', () => {
    const draft = mapPricePolicyToFormValue(existing)!;
    const value = { ...draft, combinationMode: 'STACK', factorUnit: 'PERCENTAGE', factor_base_fare: 5 };
    expect(mapPricePolicyFormToCreatePayload(value).composition?.factors?.base_fare).toBe(5);
    const patch = mapPricePolicyFormToUpdatePayload(value, existing);
    expect(patch.price).toBeUndefined();
    expect(patch.composition?.factorUnit).toBe('PERCENTAGE');
  });
  it('requires an applicable policy selection when requesting composition overrides', () => {
    expect(() => mapPriceScenarioRequest({ ...route, combinationMode: 'EXCLUSIVE' })).toThrow();
    expect(mapPriceScenarioRequest({ ...route, combinationMode: 'EXCLUSIVE', policyId: 'policy' }).policyOverride).toEqual({ policyId: 'policy', composition: { combinationMode: 'EXCLUSIVE' } });
  });
  it('uses selected map points instead of manual or stale coordinates', () => {
    const selected = { pickup: {lat:23.1,lng:-82.3}, destination: {lat:23.2,lng:-82.4}, stops:[{lat:23.15,lng:-82.35}] };
    expect(mapPricePreviewRequest({ ...route, pickupLat: 0 }, selected)).toEqual({
      vehicleCategoryId:'category', serviceClassId:'service', pickup:selected.pickup, stops:[...selected.stops, selected.destination],
    });
    expect(() => mapPricePreviewRequest(route, { ...selected, destination: null })).toThrow();
    expect(mapPriceScenarioRequest({ ...route, at: null }, selected).at).toBeUndefined();
  });
  it('preserves persisted validity instants and rejects reversed validity', () => {
    const policy = { ...existing, effectiveFrom:'2027-01-01T05:30:12.321Z', effectiveTo:'2027-01-02T05:30:12.321Z' };
    const draft = mapPricePolicyToFormValue(policy)!;
    const payload = mapPricePolicyFormToUpdatePayload({ ...draft, name:'Updated' }, policy);
    expect(payload.effectiveFrom).toBe(policy.effectiveFrom);
    expect(payload.effectiveTo).toBe(policy.effectiveTo);
    expect(() => mapPricePolicyFormToUpdatePayload({ ...draft, effectiveTo:'2026-12-31T00:00:00Z' }, policy)).toThrow();
    expect(mapPricePolicyFormToUpdatePayload({ ...draft, effectiveTo:null }, policy).effectiveTo).toBeNull();
  });
});
