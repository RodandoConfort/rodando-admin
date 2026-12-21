import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';
import { AdminTripActionsPanel } from './admin-trip-actions-panel';
import {
  AdminTrip,
  AdminTripStatus,
  AdminTripMessageTarget,
} from '../data-access/admin-trips.models';

const trip: AdminTrip = {
  id: 'trip-1',
  passengerId: 'passenger-1',
  currentStatus: 'assigning',
  paymentMode: 'cash',
  pickupPoint: { lat: 0, lng: 0 },
  stops: [],
  requestedAt: '2026-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

describe('AdminTripActionsPanel', () => {
  let fixture: ComponentFixture<AdminTripActionsPanel>;
  let panel: AdminTripActionsPanel;
  let dialog: jasmine.SpyObj<MatDialog>;
  let closed: Subject<boolean | undefined>;

  function finishConfirmation(result?: boolean): void {
    closed.next(result);
    closed.complete();
  }

  beforeEach(() => {
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.callFake(() => {
      closed = new Subject<boolean | undefined>();
      return {
        afterClosed: () => closed.asObservable(),
        close: () => finishConfirmation(false),
      } as ReturnType<MatDialog['open']>;
    });
    TestBed.configureTestingModule({
      imports: [AdminTripActionsPanel],
      providers: [{ provide: MatDialog, useValue: dialog }],
    });
    fixture = TestBed.createComponent(AdminTripActionsPanel);
    fixture.componentRef.setInput('trip', trip);
    panel = fixture.componentInstance;
    panel.reason.set('Operational incident');
  });

  it('shows only valid corrections on an arriving trip and explains required cancellation reason', () => {
    fixture.componentRef.setInput('trip', {
      ...trip,
      currentStatus: 'arriving',
      driverId: 'driver-1',
    });
    panel.reason.set('');
    fixture.detectChanges();
    expect(panel.targetStatus()).toBeNull();
    expect(panel.targetStatusField().options?.map((option) => option.value)).toEqual([
      'in_progress',
    ]);
    expect(panel.canCancelState()).toBeTrue();
    expect(panel.canCancel()).toBeFalse();
    expect(
      panel.messageTargetField().options?.find((option) => option.value === 'both')?.disabled,
    ).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Indica el motivo');
    expect(fixture.nativeElement.textContent).not.toContain('Tarifa final esperada');
    panel.reason.set('Incidencia operativa');
    expect(panel.canCancel()).toBeTrue();
  });

  it('reacts to recipient changes without editing the message again', () => {
    panel.message.set('Please contact support');
    expect(panel.canSendMessage()).toBeTrue();
    panel.messageTargetControl.setValue('driver');
    expect(panel.canSendMessage()).toBeFalse();
    panel.messageTargetControl.setValue('passenger');
    expect(panel.canSendMessage()).toBeTrue();
  });

  it('rejects generic cancellation and enables dedicated matching actions', () => {
    panel.targetStatusControl.setValue('cancelled');
    expect(panel.canOverrideStatus()).toBeFalse();
    expect(panel.canRetryMatching()).toBeTrue();
    expect(panel.canMarkNoDrivers()).toBeTrue();
    fixture.componentRef.setInput('trip', {
      ...trip,
      currentStatus: 'in_progress',
      driverId: 'driver-1',
    });
    expect(panel.canRetryMatching()).toBeFalse();
    expect(panel.canMarkNoDrivers()).toBeFalse();
    expect(panel.canCancel()).toBeTrue();
  });

  it('does not emit a cancellation without explicit confirmation', () => {
    const emitted = spyOn(panel.cancelTrip, 'emit');
    panel.confirmCancel();
    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmationDialog,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ confirmLabel: 'Cancelar viaje' }),
      }),
    );
    expect(emitted).not.toHaveBeenCalled();
    finishConfirmation(false);
    expect(emitted).not.toHaveBeenCalled();
    panel.confirmCancel();
    finishConfirmation(); // Escape or backdrop dismissal.
    expect(emitted).not.toHaveBeenCalled();
    panel.confirmCancel();
    finishConfirmation(true);
    expect(emitted).toHaveBeenCalledOnceWith({
      reason: 'Operational incident',
      internalNote: null,
    });
  });

  it('opens only one dialog and rejects stale realtime state or changed payloads', () => {
    const emitted = spyOn(panel.cancelTrip, 'emit');
    panel.confirmCancel();
    panel.confirmCancel();
    expect(dialog.open).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('trip', {
      ...trip,
      currentStatus: 'arriving',
      driverId: 'driver-1',
    });
    finishConfirmation(true);
    expect(emitted).not.toHaveBeenCalled();

    panel.confirmCancel();
    panel.reason.set('Different reason');
    finishConfirmation(true);
    expect(emitted).not.toHaveBeenCalled();

    panel.confirmCancel();
    fixture.componentRef.setInput('actionLoading', true);
    finishConfirmation(true);
    expect(emitted).not.toHaveBeenCalled();
  });

  it('does not dispatch after the component is destroyed', () => {
    const emitted = spyOn(panel.cancelTrip, 'emit');
    panel.confirmCancel();
    fixture.destroy();
    expect(emitted).not.toHaveBeenCalled();
  });

  it('renders a non-error acknowledgement with an accessible status role', () => {
    fixture.componentRef.setInput(
      'actionSuccess',
      'Mensaje registrado por el servidor; recepción no confirmada.',
    );
    fixture.detectChanges();
    const status: HTMLElement = fixture.nativeElement.querySelector('[role="status"]');
    expect(status.textContent).toContain('recepción no confirmada');
    expect(status.classList.contains('admin-trip-actions__success')).toBeTrue();
  });

  it('rejects oversized text and negative optional completion values', () => {
    fixture.componentRef.setInput('trip', {
      ...trip,
      currentStatus: 'in_progress',
      driverId: 'driver-1',
    });
    panel.targetStatusControl.setValue('completed');
    panel.fareTotal.set(-1);
    expect(panel.canOverrideStatus()).toBeFalse();
    panel.fareTotal.set(0);
    expect(panel.canOverrideStatus()).toBeTrue();
    panel.reason.set('x'.repeat(501));
    expect(panel.canCancel()).toBeFalse();
    panel.message.set('x'.repeat(1001));
    expect(panel.canSendMessage()).toBeFalse();
  });
  it('matches the A04 transition matrix with and without an assigned driver', () => {
    const statuses: AdminTripStatus[] = [
      'pending',
      'assigning',
      'accepted',
      'arriving',
      'in_progress',
      'completed',
      'cancelled',
      'no_drivers_found',
    ];
    const allowed: Partial<Record<AdminTripStatus, AdminTripStatus[]>> = {
      accepted: ['arriving', 'in_progress'],
      arriving: ['in_progress'],
      in_progress: ['completed'],
      pending: ['assigning'],
      no_drivers_found: ['assigning'],
    };
    for (const currentStatus of statuses) {
      for (const driverId of [undefined, 'driver-1']) {
        fixture.componentRef.setInput('trip', { ...trip, currentStatus, driverId });
        for (const target of statuses) {
          panel.targetStatusControl.setValue(target);
          const expected =
            (allowed[currentStatus]?.includes(target) ?? false) &&
            (target === 'assigning' ? !driverId : !!driverId);
          expect(panel.canOverrideStatus())
            .withContext(currentStatus + ' -> ' + target + ' / ' + driverId)
            .toBe(expected);
          const option = panel.targetStatusField().options?.find((item) => item.value === target);
          expect(Boolean(option)).toBe(expected);
        }
        expect(panel.canCancel()).toBe(
          ['pending', 'assigning', 'accepted', 'arriving', 'in_progress'].includes(currentStatus),
        );
        expect(panel.canRetryMatching()).toBe(
          ['pending', 'assigning', 'no_drivers_found'].includes(currentStatus),
        );
        expect(panel.canMarkNoDrivers()).toBe(
          !driverId && ['pending', 'assigning'].includes(currentStatus),
        );
      }
    }
  });

  it('emits trimmed audited payloads only when confirmed and not busy', () => {
    fixture.componentRef.setInput('trip', {
      ...trip,
      currentStatus: 'in_progress',
      driverId: 'driver-1',
    });
    panel.targetStatusControl.setValue('completed');
    panel.reason.set('  Incident  ');
    panel.internalNote.set('  Audit  ');
    panel.actualDistanceKm.set(0);
    panel.actualDurationMin.set(12);
    panel.fareTotal.set(50);
    const emitted = spyOn(panel.overrideStatus, 'emit');
    panel.confirmOverride();
    finishConfirmation(false);
    expect(emitted).not.toHaveBeenCalled();
    fixture.componentRef.setInput('actionLoading', true);
    panel.confirmOverride();
    expect(emitted).not.toHaveBeenCalled();
    fixture.componentRef.setInput('actionLoading', false);
    panel.confirmOverride();
    finishConfirmation(true);
    expect(emitted).toHaveBeenCalledOnceWith({
      targetStatus: 'completed',
      reason: 'Incident',
      internalNote: 'Audit',
      actualDistanceKm: 0,
      actualDurationMin: 12,
      fareTotal: 50,
    });
    fixture.componentRef.setInput('trip', trip);
    const noDrivers = spyOn(panel.markNoDrivers, 'emit');
    const retry = spyOn(panel.retryMatching, 'emit');
    panel.confirmNoDrivers();
    finishConfirmation(false);
    expect(noDrivers).not.toHaveBeenCalled();
    panel.confirmNoDrivers();
    finishConfirmation(true);
    panel.requestRetryMatching();
    expect(noDrivers).toHaveBeenCalledOnceWith({ reason: 'Incident', internalNote: 'Audit' });
    expect(retry).toHaveBeenCalledOnceWith({ reason: 'Incident' });
  });

  it('enforces recipient availability for all message targets, including historical trips', () => {
    const emitted = spyOn(panel.sendMessage, 'emit');
    const targets: AdminTripMessageTarget[] = ['passenger', 'driver', 'both'];
    panel.message.set('  Contact support  ');
    for (const passengerId of ['', 'passenger-1']) {
      for (const driverId of [undefined, 'driver-1']) {
        fixture.componentRef.setInput('trip', {
          ...trip,
          currentStatus: 'completed',
          passengerId,
          driverId,
        });
        for (const target of targets) {
          panel.messageTargetControl.setValue(target);
          const allowed =
            target === 'passenger'
              ? !!passengerId
              : target === 'driver'
                ? !!driverId
                : !!passengerId && !!driverId;
          expect(panel.canSendMessage()).toBe(allowed);
          emitted.calls.reset();
          panel.requestMessage();
          if (allowed)
            expect(emitted).toHaveBeenCalledOnceWith({ target, message: 'Contact support' });
          else expect(emitted).not.toHaveBeenCalled();
        }
      }
    }
    panel.message.set('   ');
    expect(panel.canSendMessage()).toBeFalse();
    panel.reason.set('   ');
    expect(panel.validReason()).toBeFalse();
    panel.message.set('Contact support');
    fixture.componentRef.setInput('actionLoading', true);
    emitted.calls.reset();
    panel.requestMessage();
    expect(emitted).not.toHaveBeenCalled();
  });
});
