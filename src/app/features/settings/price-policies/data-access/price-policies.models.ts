export enum PricePolicyScopeType {
  GLOBAL = 'GLOBAL',
  CITY = 'CITY',
  ZONE = 'ZONE',
}

export type PricePolicyConditions = {
  days_of_week?: number[];
  time_ranges?: { start: string; end: string }[];
  dates?: string[];
  date_ranges?: { from: string; to: string }[];
  exclude_dates?: string[];
};

/** Stored factors are normalized only when factor_unit is explicitly MULTIPLIER. */
export type PricePolicyPrice = {
  combination_mode?: PolicyCombinationMode;
  factor_unit?: 'MULTIPLIER';
  base_fare?: number;
  per_km?: number;
  per_minute?: number;
  minimum_fare?: number;

  booking_fee?: number;
  fixed_surcharge?: number;
  night_surcharge?: number;

  multiplier?: number;

  fuel_reference_price?: number;
  fuel_sensitivity?: number;
  fuel_min_multiplier?: number;
  fuel_max_multiplier?: number;

  demand_multiplier?: number;
  demand_max_multiplier?: number;

  hour_multiplier?: number;

  cap?: number;
};

export interface PricePolicyRelation {
  id: string;
  name?: string;
  description?: string | null;
}

export interface PricePolicy {
  id: string;
  name: string;
  scopeType: PricePolicyScopeType;
  cityId: string | null;
  city?: PricePolicyRelation | null;
  zoneId: string | null;
  zone?: PricePolicyRelation | null;
  active: boolean;
  priority: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  timezone: string;
  conditions: PricePolicyConditions;
  price: PricePolicyPrice;
  updatedBy: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PricePoliciesQuery {
  search?: string;
  scopeType?: PricePolicyScopeType | null;
  cityId?: string | null;
  zoneId?: string | null;
  active?: boolean | null;
  page?: number;
  limit?: number;
}

export interface CreatePricePolicyPayload {
  name: string;
  scopeType: PricePolicyScopeType;
  cityId?: string | null;
  zoneId?: string | null;
  active?: boolean;
  priority?: number;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  timezone?: string;
  conditions?: PricePolicyConditions;
  price: PricePolicyPrice;
  composition?: PolicyComposition;
  updatedBy?: string | null;
}

export interface UpdatePricePolicyPayload
  extends Partial<CreatePricePolicyPayload> {}

export interface PricePolicyFormValue extends Record<string, unknown> {
  name: string;
  scopeType: PricePolicyScopeType;
  cityId: string | null;
  zoneId: string | null;
  active: boolean;
  priority: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  timezone: string;
  conditionsJson: string;
  priceJson: string;
}

export const PRICE_POLICY_SCOPE_OPTIONS = [
  {
    label: 'Global',
    value: PricePolicyScopeType.GLOBAL,
  },
  {
    label: 'Ciudad',
    value: PricePolicyScopeType.CITY,
  },
  {
    label: 'Zona',
    value: PricePolicyScopeType.ZONE,
  },
] as const;

export function getPricePolicyScopeLabel(scope: PricePolicyScopeType): string {
  return PRICE_POLICY_SCOPE_OPTIONS.find((item) => item.value === scope)?.label ?? scope;
}

export function formatPricePolicyScopeTarget(policy: PricePolicy): string {
  if (policy.scopeType === PricePolicyScopeType.GLOBAL) {
    return 'Global';
  }

  if (policy.scopeType === PricePolicyScopeType.CITY) {
    return policy.city?.name ?? policy.cityId ?? 'Ciudad';
  }

  return policy.zone?.name ?? policy.zoneId ?? 'Zona';
}

export function formatPricePolicyPrice(policy: PricePolicy): string {
  const price = policy.price ?? {};
  const parts: string[] = [price.combination_mode === 'EXCLUSIVE' ? 'Excluyente' : 'Acumulable'];

  if (price.multiplier !== undefined) {
    parts.push(`Mult. ${price.multiplier}`);
  }

  if (price.booking_fee !== undefined) {
    parts.push(`Reserva ${price.booking_fee}`);
  }

  if (price.fixed_surcharge !== undefined) {
    parts.push(`Fijo ${price.fixed_surcharge}`);
  }

  if (price.fuel_reference_price !== undefined) {
    parts.push(`Fuel ref. ${price.fuel_reference_price}`);
  }

  if (price.demand_multiplier !== undefined) {
    parts.push(`Demanda ${price.demand_multiplier}`);
  }

  return parts.length ? parts.join(' · ') : '—';
}

export type PolicyCombinationMode = 'STACK' | 'EXCLUSIVE';
export type PolicyFactorUnit = 'MULTIPLIER' | 'PERCENTAGE';
export const POLICY_FACTOR_KEYS = ['base_fare', 'per_km', 'per_minute', 'minimum_fare'] as const;
export type PolicyFactorKey = typeof POLICY_FACTOR_KEYS[number];

/** Administrative opt-in; percentages are normalized by the server, not persisted as percentages. */
export interface PolicyComposition {
  combinationMode: PolicyCombinationMode;
  factorUnit?: PolicyFactorUnit;
  factors?: Partial<Record<PolicyFactorKey, number>>;
}
export interface PreviewPoint { lat: number; lng: number; }
export interface PricePreviewRequest {
  vehicleCategoryId: string;
  serviceClassId: string;
  pickup: PreviewPoint;
  stops: PreviewPoint[];
}
export interface PriceScenarioRequest extends PricePreviewRequest {
  at?: string;
  fuelPrice?: number;
  demandMultiplier?: number;
  surgeMultiplier?: number;
  distanceKm?: number;
  durationMin?: number;
  extrasTotal?: number;
  policyOverride?: { policyId: string; composition: PolicyComposition };
}
export interface CatalogOption { id: string; name: string; }
export interface PreviewCatalogs { categories: CatalogOption[]; classes: CatalogOption[]; policies: PricePolicy[]; }
export interface GeographyCatalogs { cities: CatalogOption[]; zones: CatalogOption[]; }
export interface PricePreviewResult {
  currency: string;
  surgeMultiplier: number;
  totalEstimated: number;
  breakdown: {
    vehicle_type_name: string; service_class_name: string; category_name: string;
    city_id?: string | null; zone_id?: string | null; timezone_used?: string;
    distance_km_est: number; duration_min_est: number;
    base_fare: number; cost_per_km: number; cost_per_minute: number; min_fare: number;
    booking_fee?: number; fixed_surcharge?: number; night_surcharge?: number; cap?: number | null;
    subtotal: number; total: number; total_with_extras?: number; extra_fees_total?: number;
    applied_multipliers: Record<string, number>;
    rate_card?: { policyId: string; policyIds?: string[]; scopeType: string; scopeTypes?: string[]; timezoneUsed: string };
    pricing_context?: { fuelPrice?: number | null; demandMultiplier?: number | null; surgeMultiplier?: number; estimatedSpeedKmph?: number; policyIds?: string[] };
    pricing_breakdown?: { distanceAmount?: number; timeAmount?: number; minimumFareApplied?: boolean; capApplied?: boolean; totalNoExtras?: number };
  };
  settlementPreview?: { gross: number; currency: string; percent: number; fixed: number; min: number; max: number; amount: number; net: number };
}
