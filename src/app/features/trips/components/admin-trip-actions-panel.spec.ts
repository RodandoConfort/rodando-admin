import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTripActionsPanel } from './admin-trip-actions-panel';
import { AdminTrip } from '../data-access/admin-trips.models';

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

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AdminTripActionsPanel] });
    fixture = TestBed.createComponent(AdminTripActionsPanel);
    fixture.componentRef.setInput('trip', trip);
    panel = fixture.componentInstance;
    panel.reason.set('Operational incident');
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
    const confirmation = spyOn(window, 'confirm').and.returnValue(false);
    panel.confirmCancel();
    expect(emitted).not.toHaveBeenCalled();
    confirmation.and.returnValue(true);
    panel.confirmCancel();
    expect(emitted).toHaveBeenCalledOnceWith({
      reason: 'Operational incident',
      internalNote: null,
    });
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
});
