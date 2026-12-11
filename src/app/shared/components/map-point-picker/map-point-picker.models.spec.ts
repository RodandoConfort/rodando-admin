import { mapPoint, orderedRoute, removeRoutePoint, setRoutePoint } from './map-point-picker.models';
import type { MapRouteSelection } from './map-point-picker.models';
describe('map point selection', () => {
  const empty: MapRouteSelection = { pickup:null, destination:null, stops:[] };
  it('requires origin and destination and does not invent defaults', () => {
    expect(() => orderedRoute(empty)).toThrow();
    expect(() => mapPoint('', 0)).toThrow();
    expect(() => mapPoint(false, 0)).toThrow();
    expect(() => mapPoint(91, 0)).toThrow();
    expect(() => mapPoint(0, 181)).toThrow();
    expect(mapPoint(0, '0')).toEqual({ lat:0, lng:0 });
  });
  it('keeps the destination last, with ordered immutable intermediate stops', () => {
    const a = setRoutePoint(empty, 'pickup', mapPoint(23.1,-82.3));
    const b = setRoutePoint(a, 'destination', mapPoint(23.2,-82.4));
    const c = setRoutePoint(setRoutePoint(b,'append',mapPoint(23.15,-82.35)),'append',mapPoint(23.17,-82.37));
    expect(orderedRoute(c).stops).toEqual([{lat:23.15,lng:-82.35},{lat:23.17,lng:-82.37},{lat:23.2,lng:-82.4}]);
    expect(empty.pickup).toBeNull();
    expect(b.stops.length).toBe(0);
    const moved = setRoutePoint(c,0,mapPoint(23.16,-82.36));
    expect(moved.stops[0]).toEqual({lat:23.16,lng:-82.36});
    expect(c.stops[0]).toEqual({lat:23.15,lng:-82.35});
    expect(removeRoutePoint(moved,0).stops.length).toBe(1);
  });
});
