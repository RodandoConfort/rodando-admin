import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import {
  ConfirmationDialog,
  ConfirmationDialogData,
} from '../../../shared/components/confirmation-dialog/confirmation-dialog';
import { SelectField } from '../../../shared/form/fields/select-field/select-field';
import { DynamicFieldConfig } from '../../../shared/form/form.types';

import {
  AdminCancelTripPayload,
  AdminRetryMatchingPayload,
  AdminMarkNoDriversPayload,
  AdminOverrideTripStatusPayload,
  AdminSendTripMessagePayload,
  AdminTrip,
  AdminTripMessageTarget,
  AdminTripStatus,
} from '../data-access/admin-trips.models';

@Component({
  selector: 'app-admin-trip-actions-panel',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    SelectField,
  ],
  template: `
    <section class="admin-trip-actions">
      <header class="admin-trip-actions__header">
        <h3>Acciones administrativas</h3>
        <p>Corrige fases del viaje solo ante incidencias operativas o errores de la app.</p>
      </header>

      @if (actionError(); as error) {
        <div class="admin-trip-actions__error" role="alert">
          {{ error }}
        </div>
      }

      @if (actionSuccess(); as success) {
        <div class="admin-trip-actions__success" role="status">
          {{ success }}
        </div>
      }

      <div class="admin-trip-actions__section">
        <h4>Intervenir en el viaje</h4>
        @if (hasLifecycleActions()) {
          <p class="action-help">Indica el motivo para habilitar las acciones disponibles.</p>

          <mat-form-field appearance="outline">
            <mat-label>Motivo de la intervención (obligatorio)</mat-label>
            <textarea
              matInput
              rows="3"
              maxlength="500"
              #reasonInput
              [value]="reason()"
              (input)="reason.set(reasonInput.value)"
              placeholder="Describe la incidencia (mínimo 3 caracteres)."
            ></textarea>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Nota interna</mat-label>
            <textarea
              matInput
              rows="2"
              maxlength="1000"
              #noteInput
              [value]="internalNote()"
              (input)="internalNote.set(noteInput.value)"
              placeholder="Opcional, visible solo para auditoría interna."
            ></textarea>
          </mat-form-field>

          @if (canCancelState()) {
            <button
              mat-stroked-button
              type="button"
              class="admin-trip-actions__danger"
              [disabled]="!canCancel() || actionLoading()"
              (click)="confirmCancel()"
            >
              <mat-icon>cancel</mat-icon> Cancelar viaje
            </button>
          }
          @if (canRetryState() || canMarkNoDriversState()) {
            <h4>Búsqueda de conductor</h4>
            @if (canRetryState()) {
              <button
                mat-stroked-button
                type="button"
                [disabled]="!canRetryMatching() || actionLoading()"
                (click)="requestRetryMatching()"
              >
                Reintentar búsqueda
              </button>
            }
            @if (canMarkNoDriversState()) {
              <button
                mat-stroked-button
                type="button"
                [disabled]="!canMarkNoDrivers() || actionLoading()"
                (click)="confirmNoDrivers()"
              >
                Marcar sin conductores
              </button>
            }
          }
          @if (targetStatusField().options?.length) {
            <h4>Corregir estado excepcionalmente</h4>
            <app-select-field [field]="targetStatusField()" [control]="targetStatusControl" />
            @if (targetStatus() === 'completed' && isCompletionAllowed()) {
              <div class="admin-trip-actions__completion-grid">
                <mat-form-field appearance="outline">
                  <mat-label>Distancia real km</mat-label>
                  <input
                    matInput
                    type="number"
                    min="0"
                    #distanceInput
                    [value]="actualDistanceKm() ?? ''"
                    (input)="actualDistanceKm.set(toOptionalNumber(distanceInput.value))"
                  />
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Duración real min</mat-label>
                  <input
                    matInput
                    type="number"
                    min="0"
                    #durationInput
                    [value]="actualDurationMin() ?? ''"
                    (input)="actualDurationMin.set(toOptionalNumber(durationInput.value))"
                  />
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Tarifa final esperada (opcional)</mat-label>
                  <input
                    matInput
                    type="number"
                    min="0"
                    #fareInput
                    [value]="fareTotal() ?? ''"
                    (input)="fareTotal.set(toOptionalNumber(fareInput.value))"
                  />
                </mat-form-field>
              </div>
            }

            <div class="admin-trip-actions__buttons">
              <button
                mat-flat-button
                type="button"
                [disabled]="!canOverrideStatus() || actionLoading()"
                (click)="confirmOverride()"
              >
                <mat-icon>published_with_changes</mat-icon>
                Aplicar corrección
              </button>
            </div>
          }
        } @else {
          <p class="action-help">No hay cambios de estado disponibles para este viaje.</p>
        }
      </div>

      <div class="admin-trip-actions__section">
        <h4>Mensaje operacional</h4>
        <p class="action-help">
          Se registrará una notificación para cada destinatario seleccionado. La recepción depende
          de su dispositivo.
        </p>

        <mat-form-field appearance="outline">
          <mat-label>Mensaje para los participantes</mat-label>
          <textarea
            matInput
            rows="3"
            maxlength="1000"
            #messageInput
            [value]="message()"
            (input)="message.set(messageInput.value)"
            placeholder="Escribe un mensaje operacional..."
          ></textarea>
        </mat-form-field>

        <app-select-field [field]="messageTargetField()" [control]="messageTargetControl" />

        <button
          mat-flat-button
          type="button"
          [disabled]="!canSendMessage() || actionLoading()"
          (click)="requestMessage()"
        >
          <mat-icon>send</mat-icon>
          Enviar notificación push
        </button>
      </div>
    </section>
  `,
  styles: `
    .admin-trip-actions {
      display: grid;
      gap: 1.1rem;
      padding: 1.25rem;
      border: 1px solid var(--app-border);
      border-radius: var(--radius-lg);
      background: var(--app-surface);
    }

    .admin-trip-actions__header,
    .admin-trip-actions__section {
      display: grid;
      gap: 0.85rem;
    }

    .admin-trip-actions__header h3,
    .admin-trip-actions__section h4 {
      margin: 0;
      color: var(--app-text);
      font-size: 1rem;
      font-weight: 850;
      letter-spacing: -0.02em;
    }

    .admin-trip-actions__header p {
      margin: 0;
      color: var(--app-muted);
      font-size: 0.9rem;
      font-weight: 600;
      line-height: 1.5;
    }

    .action-help {
      margin: 0;
      color: var(--app-muted);
      font-size: 0.875rem;
    }

    .admin-trip-actions mat-form-field,
    .admin-trip-actions app-select-field {
      width: 100%;
    }

    .admin-trip-actions textarea {
      resize: vertical;
      min-height: 84px;
    }

    .admin-trip-actions__completion-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.75rem;
    }

    .admin-trip-actions__buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--app-border);
    }

    .admin-trip-actions__buttons button,
    .admin-trip-actions__section > button {
      min-height: 44px;
      border-radius: var(--radius-lg);
      font-weight: 800;
    }

    .admin-trip-actions__danger {
      color: var(--app-danger);
      border-color: color-mix(in srgb, var(--app-danger) 45%, transparent);
    }

    .admin-trip-actions__error,
    .admin-trip-actions__success {
      padding: 0.9rem 1rem;
      border-radius: var(--radius-md);
      font-size: 0.9rem;
      font-weight: 750;
      line-height: 1.45;
    }

    .admin-trip-actions__error {
      color: var(--app-text);
      background: var(--app-primary-soft);
      border: 1px solid color-mix(in srgb, var(--app-danger) 45%, var(--app-border));
    }

    .admin-trip-actions__success {
      color: var(--app-text);
      background: var(--app-surface-2);
      border: 1px solid var(--app-border);
      border-inline-start: 3px solid var(--app-primary);
    }

    @media (max-width: 760px) {
      .admin-trip-actions__completion-grid {
        grid-template-columns: 1fr;
      }

      .admin-trip-actions__buttons {
        display: grid;
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTripActionsPanel {
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private confirmationRef: MatDialogRef<ConfirmationDialog, boolean> | null = null;

  readonly trip = input.required<AdminTrip>();
  readonly actionLoading = input(false);
  readonly actionError = input<string | null>(null);
  readonly actionSuccess = input<string | null>(null);

  readonly overrideStatus = output<AdminOverrideTripStatusPayload>();
  readonly cancelTrip = output<AdminCancelTripPayload>();
  readonly retryMatching = output<AdminRetryMatchingPayload>();
  readonly markNoDrivers = output<AdminMarkNoDriversPayload>();
  readonly sendMessage = output<AdminSendTripMessagePayload>();

  readonly reason = signal('');
  readonly internalNote = signal('');
  readonly message = signal('');

  readonly actualDistanceKm = signal<number | null>(null);
  readonly actualDurationMin = signal<number | null>(null);
  readonly fareTotal = signal<number | null>(null);

  readonly targetStatusControl = new FormControl<AdminTripStatus | null>(null);

  readonly messageTargetControl = new FormControl<AdminTripMessageTarget>('passenger', {
    nonNullable: true,
  });

  readonly targetStatus = toSignal(this.targetStatusControl.valueChanges, {
    initialValue: this.targetStatusControl.value,
  });
  private readonly messageTarget = toSignal(this.messageTargetControl.valueChanges, {
    initialValue: this.messageTargetControl.value,
  });

  readonly validReason = computed(
    () =>
      this.reason().trim().length >= 3 &&
      this.reason().trim().length <= 500 &&
      this.internalNote().trim().length <= 1000,
  );
  readonly canRetryState = computed(() =>
    ['pending', 'assigning', 'no_drivers_found'].includes(this.trip().currentStatus),
  );
  readonly canMarkNoDriversState = computed(
    () => !this.trip().driverId && ['pending', 'assigning'].includes(this.trip().currentStatus),
  );
  readonly canCancelState = computed(() =>
    ['pending', 'assigning', 'accepted', 'arriving', 'in_progress'].includes(
      this.trip().currentStatus,
    ),
  );
  readonly canRetryMatching = computed(() => this.validReason() && this.canRetryState());
  readonly canMarkNoDrivers = computed(() => this.validReason() && this.canMarkNoDriversState());
  readonly isCompletionAllowed = computed(() => this.isAllowedOverride(this.trip(), 'completed'));
  readonly hasLifecycleActions = computed(
    () =>
      this.canCancelState() ||
      this.canRetryState() ||
      this.canMarkNoDriversState() ||
      Boolean(this.targetStatusField().options?.length),
  );

  // Clear a stale selection when realtime advances the trip.
  private readonly resetInvalidTarget = effect(() => {
    const target = this.targetStatus();
    if (target && !this.isAllowedOverride(this.trip(), target))
      this.targetStatusControl.setValue(null);
  });

  readonly targetStatusField = computed<DynamicFieldConfig<AdminTripStatus>>(() => ({
    key: 'targetStatus',
    label: 'Estado objetivo',
    type: 'select',
    placeholder: 'Selecciona el estado',
    options: this.buildTargetStatusOptions(),
  }));

  readonly messageTargetField = computed<DynamicFieldConfig<AdminTripMessageTarget>>(() => ({
    key: 'target',
    label: 'Destinatarios',
    type: 'select',
    placeholder: 'Selecciona el destino',
    options: [
      { label: 'Pasajero', value: 'passenger', disabled: !this.trip().passengerId },
      { label: 'Conductor', value: 'driver', disabled: !this.trip().driverId },
      {
        label: 'Ambos (pasajero y conductor)',
        value: 'both',
        disabled: !this.trip().passengerId || !this.trip().driverId,
      },
    ],
  }));

  readonly canOverrideStatus = computed(() => {
    const targetStatus = this.targetStatus();
    const trip = this.trip();

    if (!this.validReason()) {
      return false;
    }

    if (!targetStatus || !this.isAllowedOverride(trip, targetStatus)) return false;
    if (targetStatus === 'completed') {
      const values = [this.actualDistanceKm(), this.actualDurationMin(), this.fareTotal()];
      if (values.some((value) => value !== null && (!Number.isFinite(value) || value < 0)))
        return false;
    }
    return true;
  });

  readonly canCancel = computed(() => this.canCancelState() && this.validReason());

  readonly canSendMessage = computed(() => {
    const target = this.messageTarget();
    const trip = this.trip();

    if (this.message().trim().length < 3 || this.message().trim().length > 1000) {
      return false;
    }

    if (target === 'driver') {
      return Boolean(trip.driverId);
    }

    if (target === 'both') {
      return Boolean(trip.passengerId && trip.driverId);
    }

    return Boolean(trip.passengerId);
  });

  /** Explicit confirmation before an exceptional lifecycle change. */
  confirmOverride(): void {
    if (!this.canOverrideStatus() || this.actionLoading()) return;
    const payload = this.buildOverridePayload();
    if (!payload) return;

    this.confirmAction(
      {
        title: 'Corregir estado del viaje',
        message: '¿Confirmas la corrección excepcional del estado del viaje?',
        confirmLabel: 'Aplicar corrección',
      },
      () =>
        this.canOverrideStatus() &&
        JSON.stringify(this.buildOverridePayload()) === JSON.stringify(payload),
      () => this.overrideStatus.emit(payload),
    );
  }

  /** Cancellation uses the audited backend endpoint, never a generic override. */
  confirmCancel(): void {
    if (!this.canCancel() || this.actionLoading()) return;
    const payload = this.buildCancelPayload();
    this.confirmAction(
      {
        title: 'Cancelar viaje',
        message: '¿Confirmas cancelar este viaje? Esta acción no se puede deshacer.',
        confirmLabel: 'Cancelar viaje',
      },
      () =>
        this.canCancel() && JSON.stringify(this.buildCancelPayload()) === JSON.stringify(payload),
      () => this.cancelTrip.emit(payload),
    );
  }

  confirmNoDrivers(): void {
    if (!this.canMarkNoDrivers() || this.actionLoading()) return;
    const payload = this.buildCancelPayload();
    this.confirmAction(
      {
        title: 'Marcar sin conductores',
        message: '¿Confirmas detener la búsqueda y marcar el viaje sin conductores?',
        confirmLabel: 'Marcar sin conductores',
      },
      () =>
        this.canMarkNoDrivers() &&
        JSON.stringify(this.buildCancelPayload()) === JSON.stringify(payload),
      () => this.markNoDrivers.emit(payload),
    );
  }

  /** Revalidate after the asynchronous dialog: realtime may have changed the trip. */
  private confirmAction(
    data: ConfirmationDialogData,
    isValid: () => boolean,
    execute: () => void,
  ): void {
    if (this.confirmationRef || this.actionLoading()) return;
    const { id, currentStatus, driverId } = this.trip();
    const ref = this.dialog.open<ConfirmationDialog, ConfirmationDialogData, boolean>(
      ConfirmationDialog,
      {
        data,
        width: '440px',
        maxWidth: 'calc(100vw - 32px)',
        panelClass: 'app-confirmation-dialog',
        autoFocus: 'first-tabbable',
      },
    );
    this.confirmationRef = ref;
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        this.confirmationRef = null;
        if (confirmed !== true || this.actionLoading()) return;
        const trip = this.trip();
        if (
          trip.id === id &&
          trip.currentStatus === currentStatus &&
          trip.driverId === driverId &&
          isValid()
        ) {
          execute();
        }
      });
  }

  private readonly closeConfirmationOnDestroy = this.destroyRef.onDestroy(() => {
    this.confirmationRef?.close(false);
  });

  /** Guards against stale UI interactions while a command is in flight. */
  requestRetryMatching(): void {
    if (this.canRetryMatching() && !this.actionLoading()) {
      this.retryMatching.emit({ reason: this.reason().trim() });
    }
  }

  /** Dispatches only valid messages to existing participants. */
  requestMessage(): void {
    if (this.canSendMessage() && !this.actionLoading()) {
      this.sendMessage.emit(this.buildMessagePayload());
    }
  }

  buildOverridePayload(): AdminOverrideTripStatusPayload | null {
    const targetStatus = this.targetStatus();
    if (!targetStatus || !this.isAllowedOverride(this.trip(), targetStatus)) return null;

    return {
      targetStatus,
      reason: this.reason().trim(),
      internalNote: this.cleanOptional(this.internalNote()),
      actualDistanceKm: targetStatus === 'completed' ? this.actualDistanceKm() : null,
      actualDurationMin: targetStatus === 'completed' ? this.actualDurationMin() : null,
      fareTotal: targetStatus === 'completed' ? this.fareTotal() : null,
    };
  }

  buildCancelPayload(): AdminCancelTripPayload {
    return {
      reason: this.reason().trim(),
      internalNote: this.cleanOptional(this.internalNote()),
    };
  }

  buildMessagePayload(): AdminSendTripMessagePayload {
    return {
      target: this.messageTarget(),
      message: this.message().trim(),
    };
  }

  toOptionalNumber(value: string): number | null {
    const numberValue = Number(value);

    return Number.isFinite(numberValue) && value !== '' ? numberValue : null;
  }

  private buildTargetStatusOptions(): DynamicFieldConfig<AdminTripStatus>['options'] {
    const trip = this.trip();

    const options: NonNullable<DynamicFieldConfig<AdminTripStatus>['options']> = [
      {
        label: 'Buscando conductor',
        value: 'assigning',
        disabled: !this.isAllowedOverride(trip, 'assigning'),
      },
      {
        label: 'Driver en camino',
        value: 'arriving',
        disabled: !this.isAllowedOverride(trip, 'arriving'),
      },
      {
        label: 'En viaje',
        value: 'in_progress',
        disabled: !this.isAllowedOverride(trip, 'in_progress'),
      },
      {
        label: 'Completado',
        value: 'completed',
        disabled: !this.isAllowedOverride(trip, 'completed'),
      },
    ];
    return options.filter((option) => !option.disabled);
  }

  /** Mirrors A04 lifecycle rules; the backend still validates every transition atomically. */
  private isAllowedOverride(trip: AdminTrip, target: AdminTripStatus): boolean {
    switch (target) {
      case 'assigning':
        return !trip.driverId && ['pending', 'no_drivers_found'].includes(trip.currentStatus);
      case 'arriving':
        return Boolean(trip.driverId) && trip.currentStatus === 'accepted';
      case 'in_progress':
        return Boolean(trip.driverId) && ['accepted', 'arriving'].includes(trip.currentStatus);
      case 'completed':
        return Boolean(trip.driverId) && trip.currentStatus === 'in_progress';
      default:
        // Cancellation and no-drivers use their dedicated commands; matching retry has its own button.
        return false;
    }
  }

  private cleanOptional(value: string): string | null {
    const trimmed = value.trim();

    return trimmed.length > 0 ? trimmed : null;
  }
}
