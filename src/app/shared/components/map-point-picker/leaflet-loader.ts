import type * as Leaflet from 'leaflet';

/** Leaflet 1.x publishes a UMD/CommonJS entry point. Bundlers can wrap it in default. */
const REQUIRED_FACTORIES = ['map', 'tileLayer', 'layerGroup', 'marker', 'divIcon', 'polyline'] as const;

function hasFactories(value: unknown): value is typeof Leaflet {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return REQUIRED_FACTORIES.every(key => typeof candidate[key] === 'function');
}

/** Normalize the lazy import without relying on synthetic default-export typings. */
export function resolveLeafletModule(module: unknown): typeof Leaflet {
  if (hasFactories(module)) return module;
  if (typeof module === 'object' && module !== null && 'default' in module && hasFactories(module.default)) {
    return module.default;
  }
  throw new TypeError('Leaflet module does not expose the required map factories');
}

/** Keep the import lazy and use the same resolver in development and optimized bundles. */
export async function loadLeaflet(): Promise<typeof Leaflet> {
  return resolveLeafletModule(await import('leaflet'));
}
