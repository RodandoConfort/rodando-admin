import { loadLeaflet, resolveLeafletModule } from './leaflet-loader';

describe('Leaflet lazy module loading', () => {
  const factory = () => undefined;
  const module = { map: factory, tileLayer: factory, layerGroup: factory, marker: factory, divIcon: factory, polyline: factory };

  it('accepts named exports', () => {
    expect(resolveLeafletModule(module)).toBe(module as unknown as ReturnType<typeof resolveLeafletModule>);
  });
  it('accepts the CommonJS default wrapper produced by bundlers', () => {
    expect(resolveLeafletModule({ default: module })).toBe(module as unknown as ReturnType<typeof resolveLeafletModule>);
  });
  it('prefers a complete namespace to an incomplete default', () => {
    const namespace = { ...module, default: {} };
    expect(resolveLeafletModule(namespace)).toBe(namespace as unknown as ReturnType<typeof resolveLeafletModule>);
  });
  it('rejects missing or incomplete factories with a useful error', () => {
    for (const value of [null, undefined, {}, { default: {} }, { map: factory }]) {
      expect(() => resolveLeafletModule(value)).toThrowError(TypeError);
    }
  });
  it('loads the real installed Leaflet package and initializes a map without network tiles', async () => {
    const leaflet = await loadLeaflet();
    const container = document.createElement('div');
    container.style.width = '320px';
    container.style.height = '240px';
    document.body.appendChild(container);
    const map = leaflet.map(container);
    try {
      map.setView([22, -79.5], 6);
      expect(map.getZoom()).toBe(6);
      expect(leaflet.layerGroup().addTo(map)).toBeTruthy();
    } finally {
      map.remove();
      container.remove();
    }
  });
});
