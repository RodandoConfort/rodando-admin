import { MapPointPicker } from '../../../../shared/components/map-point-picker/map-point-picker';
import type { MapRouteSelection } from '../../../../shared/components/map-point-picker/map-point-picker.models';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { finalize } from 'rxjs';
import { EntityPageCard } from '../../../../shared/components/entity-page-card/entity-page-card';
import { DynamicForm } from '../../../../shared/form/dynamic-form/dynamic-form';
import type { DynamicFormValue } from '../../../../shared/form/dynamic-form-builder';
import { developmentLog } from '../../../../core/diagnostics/development-log';
import { PricePoliciesSegments } from '../components/price-policies-segments/price-policies-segments';
import { buildPricePolicySimulatorFormConfig } from '../config/price-policy-simulator-form.config';
import { mapPricePreviewRequest, mapPriceScenarioRequest } from '../config/price-policy-simulator.mapper';
import { PricePoliciesHttp } from '../data-access/price-policies.http';
import type { PreviewCatalogs, PricePreviewResult } from '../data-access/price-policies.models';

@Component({
  selector: 'app-price-policy-simulator-page',
  standalone: true,
  imports: [EntityPageCard, DynamicForm, PricePoliciesSegments, MatButtonModule, MapPointPicker],
  template: `
    <app-entity-page-card title="Simulador de precios" subtitle="Consulta el motor real de precios sin crear viajes ni guardar cambios." icon="calculate">
      <app-price-policies-segments />
      <section class="price-policy-simulator-page">
        <section class="price-policy-simulator-page__intro">
          <strong>Motor de precios del backend</strong>
          <div>
            <button mat-stroked-button type="button" [disabled]="busy() || !scenario()" (click)="setScenario(false)">Configuración vigente</button>
            <button mat-stroked-button type="button" [disabled]="busy() || scenario()" (click)="setScenario(true)">Escenario hipotético</button>
          </div>
          <p>{{ scenario() ? 'Los factores opcionales solo afectan esta simulación. No se guarda ninguna modificación.' : 'Se aplican las tarifas, políticas, geografía y System Settings vigentes.' }}</p>
          <p>El backend estima distancia en línea geodésica entre paradas y duración mediante la velocidad configurada. No es una ruta de navegación ni una liquidación final.</p>
        </section>
        @if (catalogError(); as error) {
          <p class="price-policy-simulator-page__error" role="alert">{{ error }}</p>
          <button mat-stroked-button type="button" (click)="loadCatalogs()">Reintentar</button>
        } @else if (formConfig(); as config) {
          <app-map-point-picker [value]="routeSelection()" [disabled]="busy()" (valueChange)="onRouteChange($event)" />
          <app-dynamic-form [config]="config" [saving]="busy()" [error]="formError()" debugScope="price-policies:preview" (submitted)="simulate($event)" (cancelled)="clearResult()" />
        } @else { <p>Cargando catálogos...</p> }
        @if (result(); as quote) {
          <section class="price-policy-simulator-page__result">
            <article class="price-policy-simulator-page__total"><span>Último cálculo · precio estimado del pasajero</span><strong>{{ quote.totalEstimated }} {{ quote.currency }}</strong></article>
            <article><span>Subtotal</span><strong>{{ quote.breakdown.subtotal }} {{ quote.currency }}</strong></article>
            <article><span>Distancia / duración</span><strong>{{ quote.breakdown.distance_km_est }} km / {{ quote.breakdown.duration_min_est }} min</strong></article>
            <article><span>Multiplicador final</span><strong>{{ quote.breakdown.applied_multipliers['final_multiplier'] }}</strong></article>
          </section>
          <section class="price-policy-simulator-page__breakdown">
            <article>
              <h3>Contexto efectivo</h3>
              <dl>
                <div><dt>Vehículo</dt><dd>{{ quote.breakdown.vehicle_type_name }}</dd></div>
                <div><dt>Clase</dt><dd>{{ quote.breakdown.service_class_name }}</dd></div>
                <div><dt>Ciudad</dt><dd>{{ quote.breakdown.city_id ?? 'Sin ciudad' }}</dd></div>
                <div><dt>Zona</dt><dd>{{ quote.breakdown.zone_id ?? 'Sin zona' }}</dd></div>
                <div><dt>Zona horaria</dt><dd>{{ quote.breakdown.timezone_used ?? '—' }}</dd></div>
                <div><dt>Combustible</dt><dd>{{ quote.breakdown.pricing_context?.fuelPrice ?? '—' }}</dd></div>
                <div><dt>Velocidad</dt><dd>{{ quote.breakdown.pricing_context?.estimatedSpeedKmph ?? '—' }} km/h</dd></div>
              </dl>
            </article>
            <article>
              <h3>Desglose</h3>
              <dl>
                <div><dt>Base</dt><dd>{{ quote.breakdown.base_fare }} {{ quote.currency }}</dd></div>
                <div><dt>Distancia</dt><dd>{{ quote.breakdown.pricing_breakdown?.distanceAmount ?? '—' }} {{ quote.currency }}</dd></div>
                <div><dt>Tiempo</dt><dd>{{ quote.breakdown.pricing_breakdown?.timeAmount ?? '—' }} {{ quote.currency }}</dd></div>
                <div><dt>Reserva</dt><dd>{{ quote.breakdown.booking_fee ?? 0 }} {{ quote.currency }}</dd></div>
                <div><dt>Recargo fijo</dt><dd>{{ quote.breakdown.fixed_surcharge ?? 0 }} {{ quote.currency }}</dd></div>
                <div><dt>Nocturno</dt><dd>{{ quote.breakdown.night_surcharge ?? 0 }} {{ quote.currency }}</dd></div>
                <div><dt>Extras hipotéticos</dt><dd>{{ quote.breakdown.extra_fees_total ?? 0 }} {{ quote.currency }}</dd></div>
                <div><dt>Mínimo aplicado</dt><dd>{{ quote.breakdown.pricing_breakdown?.minimumFareApplied ? 'Sí' : 'No' }}</dd></div>
                <div><dt>Tope aplicado</dt><dd>{{ quote.breakdown.pricing_breakdown?.capApplied ? 'Sí' : 'No' }}</dd></div>
              </dl>
            </article>
          </section>
          <section class="price-policy-simulator-page__policy">
            <strong>Políticas aplicadas por el backend</strong>
            @for (id of appliedIds(); track id) { <p>{{ policyName(id) }}</p> }
            <small>Ámbito: {{ quote.breakdown.rate_card?.scopeType ?? '—' }}</small>
          </section>
          @if (quote.settlementPreview; as settlement) {
            <section class="price-policy-simulator-page__result">
              <article><span>Comisión estimada</span><strong>{{ settlement.amount }} {{ settlement.currency }}</strong></article>
              <article><span>Neto estimado del conductor</span><strong>{{ settlement.net }} {{ settlement.currency }}</strong></article>
              <article><span>Porcentaje / fijo</span><strong>{{ settlement.percent }} % / {{ settlement.fixed }} {{ settlement.currency }}</strong></article>
            </section>
            <p>Liquidación orientativa según las comisiones vigentes; no genera movimientos.</p>
          }
          <section class="price-policy-simulator-page__raw"><h3>Desglose técnico devuelto por el servidor</h3><pre>{{ stringify(quote.breakdown) }}</pre></section>
        }
      </section>
    </app-entity-page-card>
  `,
  styles: `
    .price-policy-simulator-page {
      display: grid;
      gap: 1.5rem;
    }

    .price-policy-simulator-page__intro,
    .price-policy-simulator-page__policy,
    .price-policy-simulator-page__empty,
    .price-policy-simulator-page__raw,
    .price-policy-simulator-page__breakdown article {
      display: grid;
      gap: 0.5rem;
      padding: 1rem;
      border: 1px solid var(--app-border);
      border-radius: var(--radius-lg);
      background: var(--app-surface);
    }

    .price-policy-simulator-page__intro strong,
    .price-policy-simulator-page__empty strong,
    .price-policy-simulator-page__policy strong {
      color: var(--app-text);
      font-weight: 900;
    }

    .price-policy-simulator-page__intro p,
    .price-policy-simulator-page__empty p,
    .price-policy-simulator-page__policy small {
      margin: 0;
      color: var(--app-text-muted);
      font-size: 0.9rem;
      font-weight: 650;
      line-height: 1.5;
    }

    .price-policy-simulator-page__policy span {
      color: var(--app-text-muted);
      font-size: 0.78rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .price-policy-simulator-page__result {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1rem;
    }

    .price-policy-simulator-page__result article {
      display: grid;
      gap: 0.35rem;
      padding: 1rem;
      border: 1px solid var(--app-border);
      border-radius: var(--radius-lg);
      background: var(--app-surface);
    }

    .price-policy-simulator-page__result span {
      color: var(--app-text-muted);
      font-size: 0.8rem;
      font-weight: 750;
    }

    .price-policy-simulator-page__result strong {
      color: var(--app-text);
      font-size: 1rem;
      font-weight: 900;
    }

    .price-policy-simulator-page__total {
      background: linear-gradient(
        135deg,
        color-mix(in srgb, var(--app-primary) 14%, var(--app-surface)),
        var(--app-surface)
      ) !important;
      border-color: color-mix(
        in srgb,
        var(--app-primary) 38%,
        var(--app-border)
      ) !important;
    }

    .price-policy-simulator-page__total strong {
      color: var(--app-primary);
      font-size: 1.55rem;
    }

    .price-policy-simulator-page__breakdown {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }

    .price-policy-simulator-page__breakdown h3,
    .price-policy-simulator-page__raw h3 {
      margin: 0;
      color: var(--app-text);
      font-size: 1rem;
      font-weight: 850;
    }

    .price-policy-simulator-page__breakdown dl {
      display: grid;
      gap: 0.7rem;
      margin: 0;
    }

    .price-policy-simulator-page__breakdown dl div {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding-bottom: 0.65rem;
      border-bottom: 1px solid var(--app-border);
    }

    .price-policy-simulator-page__breakdown dt {
      color: var(--app-text-muted);
      font-weight: 700;
    }

    .price-policy-simulator-page__breakdown dd {
      margin: 0;
      color: var(--app-text);
      font-weight: 900;
    }

    .price-policy-simulator-page__raw pre {
      margin: 0;
      padding: 1rem;
      overflow: auto;
      color: var(--app-text);
      background: var(--app-surface-2);
      border-radius: var(--radius-lg);
      font-size: 0.85rem;
      line-height: 1.5;
    }

    .price-policy-simulator-page__error {
      margin-bottom: 1.25rem;
      padding: 0.95rem 1rem;
      color: var(--app-danger);
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: var(--radius-lg);
      font-size: 0.9rem;
      font-weight: 750;
      line-height: 1.5;
    }

    html[data-theme='dark'] .price-policy-simulator-page__error {
      color: #fca5a5;
      background: rgb(220 38 38 / 12%);
      border-color: rgb(248 113 113 / 28%);
    }

    @media (max-width: 1100px) {
      .price-policy-simulator-page__result,
      .price-policy-simulator-page__breakdown {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 720px) {
      .price-policy-simulator-page__result,
      .price-policy-simulator-page__breakdown {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PricePolicySimulatorPage {
  private readonly http = inject(PricePoliciesHttp);
  private readonly destroyRef = inject(DestroyRef);
  readonly catalogs = signal<PreviewCatalogs | null>(null);
  readonly catalogError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly scenario = signal(false);
  /** Shared by both simulator modes; switching modes never invents or drops map points. */
  readonly routeSelection = signal<MapRouteSelection>({ pickup: null, destination: null, stops: [] });
  readonly busy = signal(false);
  readonly result = signal<PricePreviewResult | null>(null);
  readonly formConfig = computed(() => {
    const catalog = this.catalogs();
    return catalog ? buildPricePolicySimulatorFormConfig(catalog, this.scenario()) : null;
  });
  readonly appliedIds = computed(() => {
    const card = this.result()?.breakdown.rate_card;
    return card?.policyIds ?? (card?.policyId ? [card.policyId] : []);
  });
  constructor() { this.loadCatalogs(); }

  /** Catalog loading is independent of the table and its pagination. */
  loadCatalogs(): void {
    this.catalogError.set(null);
    this.http.getPreviewCatalogs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: catalog => this.catalogs.set(catalog),
      error: () => this.catalogError.set('No se pudieron cargar los catálogos de simulación.'),
    });
  }
  setScenario(value: boolean): void {
    if (this.busy()) return;
    this.scenario.set(value);
    this.clearResult();
  }

  /** Changing the route invalidates the previous result. */
  onRouteChange(route: MapRouteSelection): void {
    if (this.busy()) return;
    this.routeSelection.set(route);
    this.clearResult();
  }

  /** No local fare fallback: a failed server request cannot appear as a real quote. */
  simulate(value: DynamicFormValue): void {
    if (this.busy()) return;
    this.clearResult();
    try {
      const scenario = this.scenario();
      const route = this.routeSelection();
      const payload = scenario ? mapPriceScenarioRequest(value, route) : mapPricePreviewRequest(value, route);
      this.busy.set(true);
      developmentLog('price-policies', 'preview.request', { scenario });
      this.http.preview(payload, scenario).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
        next: quote => {
          if (!quote || !Number.isFinite(quote.totalEstimated) || !quote.currency || !quote.breakdown) {
            this.formError.set('El servidor devolvió una estimación incompleta.');
            return;
          }
          this.result.set(quote);
          developmentLog('price-policies', 'preview.success');
        },
        error: (error: unknown) => {
          developmentLog('price-policies', 'preview.failed', { status: error instanceof HttpErrorResponse ? error.status : null }, true);
          const body: unknown = error instanceof HttpErrorResponse ? error.error : null;
          const message = body && typeof body === 'object' && 'message' in body ? body.message : null;
          this.formError.set(typeof message === 'string' ? message : Array.isArray(message) ? message.filter((part): part is string => typeof part === 'string').join(' ') : 'No se pudo calcular la estimación en el backend.');
        },
      });
    } catch (error) {
      this.busy.set(false);
      this.formError.set(error instanceof Error ? error.message : 'Revisa los datos de simulación.');
    }
  }
  clearResult(): void {
    if (this.busy()) return;
    this.formError.set(null);
    this.result.set(null);
  }
  policyName(id: string): string { return this.catalogs()?.policies.find(policy => policy.id === id)?.name ?? id; }
  stringify(value: unknown): string { return JSON.stringify(value, null, 2); }
}
