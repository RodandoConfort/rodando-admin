/** Independent of Leaflet and of any particular API feature. */
export interface MapPoint { lat: number; lng: number; }
export interface MapRouteSelection {
  pickup: MapPoint | null;
  destination: MapPoint | null;
  stops: readonly MapPoint[];
}
export type PointTarget = 'pickup' | 'destination' | 'append' | number;

/** Empty input never becomes a coordinate at zero. Keep explicit zero valid. */
export function mapPoint(lat: unknown, lng: unknown): MapPoint {
  const parse = (raw: unknown): number => {
    if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) throw new Error('Introduce ambas coordenadas.');
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error('Las coordenadas deben ser números válidos.');
    return value;
  };
  const latitude = parse(lat);
  const longitude = parse(lng);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Latitud o longitud fuera de rango.');
  return { lat: Math.round(latitude * 1e6) / 1e6, lng: Math.round(longitude * 1e6) / 1e6 };
}

/** Update one point without mutating the caller's route or reordering stops. */
export function setRoutePoint(route: MapRouteSelection, target: PointTarget, point: MapPoint): MapRouteSelection {
  if (target === 'pickup' || target === 'destination') return { ...route, [target]: point };
  if (target === 'append') return { ...route, stops: [...route.stops, point] };
  if (!Number.isInteger(target) || target < 0 || target >= route.stops.length) throw new Error('Parada no válida.');
  return { ...route, stops: route.stops.map((stop, index) => index === target ? point : stop) };
}
export function removeRoutePoint(route: MapRouteSelection, target: Exclude<PointTarget, 'append'>): MapRouteSelection {
  if (target === 'pickup' || target === 'destination') return { ...route, [target]: null };
  return { ...route, stops: route.stops.filter((_, index) => index !== target) };
}

/** The API expects the destination at the end of its stops array. */
export function orderedRoute(route: MapRouteSelection): { pickup: MapPoint; stops: MapPoint[] } {
  if (!route.pickup || !route.destination) throw new Error('Selecciona el origen y el destino del viaje.');
  return { pickup: mapPoint(route.pickup.lat, route.pickup.lng), stops: [...route.stops, route.destination].map(p => mapPoint(p.lat, p.lng)) };
}
