import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  DestroyRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { EntityPageCard } from '../../../../shared/components/entity-page-card/entity-page-card';
import { EntityPageCardAction } from '../../../../shared/components/entity-page-card/entity-page-card.types';
import { DynamicForm } from '../../../../shared/form/dynamic-form/dynamic-form';
import { DynamicFormValue } from '../../../../shared/form/dynamic-form-builder';

import { PricePoliciesSegments } from '../components/price-policies-segments/price-policies-segments';
import { buildPricePolicyFormConfig } from '../config/price-policies-form.config';
import { PricePoliciesHttp } from '../data-access/price-policies.http';
import type { GeographyCatalogs } from '../data-access/price-policies.models';
import { PricePoliciesStore } from '../data-access/price-policies.store';
import { mapPricePolicyFormToCreatePayload } from '../config/price-policies-form.mapper';

@Component({
  selector: 'app-price-policy-create-page',
  standalone: true,
  imports: [
    EntityPageCard,
    DynamicForm,
    PricePoliciesSegments,
  ],
  template: `
    <app-entity-page-card
      title="Crear política de precio"
      subtitle="Registra una regla global, por ciudad o por zona para ajustar tarifas."
      icon="add_circle"
      [actions]="cardActions()"
      (actionClick)="onCardAction($event)"
    >
      <app-price-policies-segments />

      @if (catalogError(); as error) {
        <p role="alert">{{ error }}</p><button type="button" (click)="loadCatalogs()">Reintentar</button>
      } @else if (formConfig(); as config) {
      <app-dynamic-form
        [config]="config"
        debugScope="price-policies:create"
        [saving]="store.createSaving()"
        [error]="store.createError()"
        (submitted)="submit($event)"
        (cancelled)="goBack()"
      />
      } @else { <p>Cargando catálogos...</p> }
    </app-entity-page-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PricePolicyCreatePage {
  readonly store = inject(PricePoliciesStore);

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly http = inject(PricePoliciesHttp);
  private readonly destroyRef = inject(DestroyRef);
  readonly catalogs = signal<GeographyCatalogs | null>(null);
  readonly catalogError = signal<string | null>(null);
  readonly formConfig = computed(() => {
    const catalogs = this.catalogs();
    return catalogs ? buildPricePolicyFormConfig(catalogs, false) : null;
  });

  constructor() { this.loadCatalogs(); }

  /** Retry catalog loading without resetting a valid form. */
  loadCatalogs(): void {
    this.catalogError.set(null);
    this.http.getGeographyCatalogs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: catalogs => this.catalogs.set(catalogs),
      error: () => this.catalogError.set('No se pudieron cargar las ciudades y zonas.'),
    });
  }

  readonly cardActions = computed<readonly EntityPageCardAction[]>(() => [
    {
      key: 'back',
      label: 'Volver',
      icon: 'arrow_back',
      placement: 'header',
      variant: 'text',
      tone: 'neutral',
    },
  ]);

  private readonly clearStateEffect = effect(() => {
    this.store.clearCreateState();
  });

  private readonly navigateAfterCreateEffect = effect(() => {
    const created = this.store.createdPolicy();

    if (!created) {
      return;
    }

    this.store.clearCreateState();

    this.router.navigate(['..', created.id], {
      relativeTo: this.route,
    });
  });

  submit(value: DynamicFormValue): void {
    if (this.store.createSaving()) return;
    try {
      this.store.createPolicy(
        mapPricePolicyFormToCreatePayload(value),
      );
    } catch (error) {
      this.store.setLocalCreateError(
        error instanceof Error
          ? error.message
          : 'La política de precio no es válida.',
      );
    }
  }

  onCardAction(actionKey: string): void {
    if (actionKey === 'back') {
      this.goBack();
    }
  }

  goBack(): void {
    this.router.navigate(['..'], {
      relativeTo: this.route,
    });
  }
}
