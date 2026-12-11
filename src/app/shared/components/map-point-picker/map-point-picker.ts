import {
  afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type * as Leaflet from 'leaflet';
import { developmentLog } from '../../../core/diagnostics/development-log';
import { loadLeaflet } from './leaflet-loader';
import { mapPoint, removeRoutePoint, setRoutePoint } from './map-point-picker.models';
import type { MapPoint, MapRouteSelection, PointTarget } from './map-point-picker.models';

interface PickerMarker { point: MapPoint; target: Exclude<PointTarget, 'append'>; label: string; text: string; color: string; }

/** Lazy Leaflet selector: only visible OSM tiles are requested; route values stay in the caller. */
@Component({
  selector: 'app-map-point-picker',
  standalone: true,
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './map-point-picker.html',
  styleUrl: './map-point-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapPointPicker {
  readonly value = input.required<MapRouteSelection>();
  readonly disabled = input(false);
  readonly center = input<MapPoint>({ lat: 22, lng: -79.5 });
  readonly zoom = input(6);
  readonly tileUrl = input('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  readonly valueChange = output<MapRouteSelection>();
  readonly target = signal<PointTarget | null>('pickup');
  readonly ready = signal(false);
  readonly loading = signal(true);
  readonly mapError = signal<string | null>(null);
  readonly pointError = signal<string | null>(null);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('mapHost');
  private readonly destroyRef = inject(DestroyRef);
  private map?: Leaflet.Map;
  private library?: typeof Leaflet;
  private layer?: Leaflet.LayerGroup;
  private tiles?: Leaflet.TileLayer;
  private initializing = false;
  private tileFailureReported = false;
  private observer?: ResizeObserver;
  private destroyed = false;

  constructor() {
    afterNextRender(() => { void this.initialize(); });
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.disposeMap();
    });
    effect(() => {
      const route = this.value();
      const disabled = this.disabled();
      if (this.ready()) this.draw(route, disabled);
    });
  }

  /** Import only on entering the picker; distinguish loader, host and tile failures. */
  private async initialize(): Promise<void> {
    if (this.destroyed || this.initializing || this.ready()) return;
    this.initializing = true;
    this.loading.set(true);
    this.mapError.set(null);
    this.tileFailureReported = false;
    let stage = 'import';
    try {
      developmentLog('map-point-picker', 'initialization.start');
      const library = await loadLeaflet();
      if (this.destroyed) return;
      this.library = library;
      stage = 'host';
      const host = this.host().nativeElement;
      if (!host.isConnected) throw new Error('Map host is not connected');
      // A fresh inner container makes a retry safe even after a partially failed map constructor.
      const container = host.ownerDocument.createElement('div');
      container.style.width = '100%';
      container.style.height = '100%';
      host.replaceChildren(container);
      stage = 'map';
      const center = this.center();
      this.map = library.map(container, { scrollWheelZoom: false });
      this.map.setView([center.lat, center.lng], this.zoom());
      stage = 'tiles';
      const tiles = library.tileLayer(this.tileUrl(), {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      });
      this.tiles = tiles;
      // Register before addTo; no tile URL, token or coordinates are written to logs.
      tiles.on('tileerror', () => {
        if (this.destroyed) return;
        this.mapError.set('No se pudieron cargar algunas teselas. Puedes reintentar o introducir los puntos en el modo manual.');
        if (!this.tileFailureReported) {
          this.tileFailureReported = true;
          console.warn('[Rodando:map-point-picker] tiles.failed');
        }
      });
      tiles.on('load', () => {
        if (!this.destroyed && !this.tileFailureReported) this.mapError.set(null);
      });
      tiles.addTo(this.map);
      stage = 'layers';
      this.layer = library.layerGroup().addTo(this.map);
      this.map.on('click', (event: Leaflet.LeafletMouseEvent) => {
        if (this.disabled() || this.target() === null) return;
        const coordinate = event.latlng.wrap();
        this.choose(coordinate.lat, coordinate.lng);
      });
      stage = 'resize';
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.map?.invalidateSize({ pan: false }));
        this.observer.observe(host);
      }
      this.ready.set(true);
      developmentLog('map-point-picker', 'initialization.ready');
    } catch (error: unknown) {
      if (!this.destroyed) {
        this.ready.set(false);
        // Visible in optimized Vercel builds, unlike opt-in development logs.
        const name = error instanceof Error ? error.name : 'UnknownError';
        const message = error instanceof Error ? error.message.replace(/https?:\/\/[^\s]+/gi, '[URL]').slice(0, 240) : 'Unknown initialization error';
        console.warn('[Rodando:map-point-picker] initialization.failed', { stage, name, message });
        this.disposeMap();
        this.mapError.set('No se pudo iniciar el mapa. Reintenta o utiliza la selección manual de coordenadas.');
      }
    } finally {
      this.initializing = false;
      if (!this.destroyed) this.loading.set(false);
    }
  }

  /** Retry without clearing the parent-owned origin, destination or stops. */
  retry(): void {
    if (this.disabled() || this.loading() || this.destroyed) return;
    if (this.ready() && this.tiles) {
      this.tileFailureReported = false;
      this.mapError.set(null);
      this.tiles.redraw();
      developmentLog('map-point-picker', 'tiles.retry');
      return;
    }
    void this.initialize();
  }

  /** Release the map and observer on failure and navigation away. */
  private disposeMap(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    try {
      this.map?.remove();
    } catch {
      console.warn('[Rodando:map-point-picker] cleanup.failed');
    } finally {
      this.map = undefined;
      this.tiles = undefined;
      this.layer = undefined;
      this.library = undefined;
    }
  }

  select(target: PointTarget): void {
    if (this.disabled()) return;
    this.target.set(target);
    this.pointError.set(null);
  }
  targetLabel(): string {
    const target = this.target();
    if (target === 'pickup') return 'origen';
    if (target === 'destination') return 'destino';
    if (target === 'append') return 'nueva parada';
    return typeof target === 'number' ? 'parada ' + (target + 1) : 'ningún punto';
  }

  /** Shared selection path for map clicks and the optional keyboard-accessible fallback. */
  choose(lat: unknown, lng: unknown): void {
    const target = this.target();
    if (this.disabled()) return;
    if (target === null) { this.pointError.set('Selecciona primero el punto que deseas establecer.'); return; }
    try {
      const next = setRoutePoint(this.value(), target, mapPoint(lat, lng));
      this.valueChange.emit(next);
      this.pointError.set(null);
      this.target.set(!next.pickup ? 'pickup' : !next.destination ? 'destination' : null);
    } catch (error) {
      this.pointError.set(error instanceof Error ? error.message : 'Coordenadas no válidas.');
    }
  }

  remove(target: Exclude<PointTarget, 'append'>): void {
    if (this.disabled()) return;
    this.valueChange.emit(removeRoutePoint(this.value(), target));
    this.target.set(target === 'pickup' || target === 'destination' ? target : null);
    this.pointError.set(null);
  }

  private markers(route: MapRouteSelection): PickerMarker[] {
    const markers: PickerMarker[] = [];
    if (route.pickup) markers.push({ point: route.pickup, target: 'pickup', label: 'Origen', text: 'O', color: '#15803d' });
    route.stops.forEach((point, index) => markers.push({ point, target: index, label: 'Parada ' + (index + 1), text: String(index + 1), color: '#a16207' }));
    if (route.destination) markers.push({ point: route.destination, target: 'destination', label: 'Destino', text: 'D', color: '#b91c1c' });
    return markers;
  }

  /** The dashed line is only a visual connection, never a navigation route. */
  private draw(route: MapRouteSelection, disabled: boolean): void {
    const library = this.library;
    const layer = this.layer;
    if (!library || !layer) return;
    layer.clearLayers();
    const markers = this.markers(route);
    const points: Leaflet.LatLngTuple[] = markers.map(({ point }) => [point.lat, point.lng]);
    if (points.length > 1) library.polyline(points, { dashArray: '6 8', weight: 3, color: '#2563eb', interactive: false }).addTo(layer);
    for (const item of markers) {
      // Only fixed labels and generated integer indexes enter the marker markup.
      const icon = library.divIcon({
        className: '',
        html: '<span style="display:grid;place-items:center;width:30px;height:30px;border:2px solid white;border-radius:50%;background:' + item.color + ';color:white;font-weight:700;box-shadow:0 1px 4px #0006">' + item.text + '</span>',
        iconSize: [30, 30], iconAnchor: [15, 15],
      });
      const marker = library.marker([item.point.lat, item.point.lng], { icon, title: item.label, alt: item.label, draggable: !disabled }).addTo(layer);
      marker.bindTooltip(item.label);
      marker.on('dragend', () => {
        if (this.disabled()) { marker.setLatLng([item.point.lat, item.point.lng]); return; }
        const position = marker.getLatLng().wrap();
        try {
          this.valueChange.emit(setRoutePoint(this.value(), item.target, mapPoint(position.lat, position.lng)));
          this.pointError.set(null);
        } catch (error) {
          marker.setLatLng([item.point.lat, item.point.lng]);
          this.pointError.set(error instanceof Error ? error.message : 'Coordenadas no válidas.');
        }
      });
    }
  }

  fitPoints(): void {
    const points = this.markers(this.value()).map(({ point }): Leaflet.LatLngTuple => [point.lat, point.lng]);
    if (!this.map || !points.length) return;
    this.map.fitBounds(points, { padding: [35, 35], maxZoom: 15 });
  }

  coordinateLabel(point: MapPoint | null): string {
    return point ? point.lat.toFixed(6) + ', ' + point.lng.toFixed(6) : 'Sin seleccionar';
  }
}
