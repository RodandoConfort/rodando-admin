import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Subject, of, throwError } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth.store';
import { AdminRealtimeService } from '../../../core/realtime/admin-realtime.service';
import { AdminRealtimeConnectionStatus } from '../../../core/realtime/admin-realtime.events';
import { PaginationMeta } from '../../../core/api/pagination.model';
import { AdminTripsHttp } from './admin-trips-http.service';
import { AdminTripsStore } from './admin-trips.store';
import { AdminTrip } from './admin-trips.models';

const trip: AdminTrip = {
  id: 'trip-1',
  passengerId: 'passenger-1',
  driverId: 'driver-1',
  currentStatus: 'in_progress',
  paymentMode: 'cash',
  pickupPoint: { lat: 0, lng: 0 },
  stops: [],
  requestedAt: '2026-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const meta: PaginationMeta = {
  total: 0,
  page: 1,
  limit: 10,
  pageCount: 0,
  hasNext: false,
  hasPrev: false,
  nextPage: null,
  prevPage: null,
};

describe('AdminTripsStore regression', () => {
  let store: AdminTripsStore;
  let http: jasmine.SpyObj<AdminTripsHttp>;
  let realtime: jasmine.SpyObj<AdminRealtimeService>;
  let statuses: Subject<AdminRealtimeConnectionStatus>;

  beforeEach(() => {
    http = jasmine.createSpyObj<AdminTripsHttp>('AdminTripsHttp', [
      'getTrips',
      'getTripById',
      'getTripEvents',
      'cancelTrip',
      'sendMessage',
      'retryMatching',
      'markNoDrivers',
      'overrideStatus',
    ]);
    http.getTrips.and.returnValue(of({ items: [], meta, message: 'OK' }));
    http.getTripById.and.returnValue(of(trip));
    http.getTripEvents.and.returnValue(of([]));
    realtime = jasmine.createSpyObj<AdminRealtimeService>('AdminRealtimeService', [
      'connect',
      'disconnect',
      'joinTripRoom',
      'leaveTripRoom',
      'connectionStatusChanges',
      'on',
    ]);
    statuses = new Subject<AdminRealtimeConnectionStatus>();
    realtime.connectionStatusChanges.and.returnValue(statuses);
    realtime.on.and.returnValue(NEVER);
    TestBed.configureTestingModule({
      providers: [
        AdminTripsStore,
        { provide: AdminTripsHttp, useValue: http },
        { provide: AdminRealtimeService, useValue: realtime },
        { provide: AuthStore, useValue: { accessToken: signal('test-token') } },
      ],
    });
    store = TestBed.inject(AdminTripsStore);
  });

  it('keeps the newest list response when searches overlap', () => {
    const older = new Subject<{ items: AdminTrip[]; meta: PaginationMeta; message: string }>();
    const newer = new Subject<{ items: AdminTrip[]; meta: PaginationMeta; message: string }>();
    http.getTrips.and.returnValues(older, newer);
    store.setSearch('old');
    store.setSearch('new');
    expect(store.listLoading()).toBeTrue();
    newer.next({ items: [trip], meta, message: 'OK' });
    newer.complete();
    older.next({ items: [], meta, message: 'OK' });
    older.complete();
    expect(store.trips()).toEqual([trip]);
    expect(store.listLoading()).toBeFalse();
    expect(store.query().page).toBe(1);
  });

  it('allows historical statuses instead of intersecting with active-only', () => {
    store.setPage(3, 25);
    store.setStatusFilter('completed');
    expect(http.getTrips).toHaveBeenCalledWith(
      jasmine.objectContaining({
        page: 1,
        limit: 25,
        status: 'completed',
        onlyActive: null,
      }),
    );
  });

  it('exposes errors and ends list loading', () => {
    http.getTrips.and.returnValue(throwError(() => new Error('Unavailable')));
    store.reloadTrips();
    expect(store.listError()).toBe('Unavailable');
    expect(store.listLoading()).toBeFalse();
  });

  it('prevents duplicate mutations and reloads the authoritative filtered list', () => {
    const pending = new Subject<AdminTrip>();
    http.cancelTrip.and.returnValue(pending);
    store.loadTripDetail(trip.id);
    expect(store.trips()).toEqual([]);
    store.cancelTrip(trip.id, { reason: 'Operational incident' });
    store.cancelTrip(trip.id, { reason: 'Repeated click' });
    expect(http.cancelTrip).toHaveBeenCalledTimes(1);
    expect(store.actionLoading()).toBeTrue();
    pending.next({ ...trip, currentStatus: 'cancelled' });
    pending.complete();
    expect(store.actionLoading()).toBeFalse();
    expect(store.selectedTrip()?.currentStatus).toBe('cancelled');
    expect(store.trips()).toEqual([]);
    expect(http.getTrips).toHaveBeenCalledTimes(1);
  });

  it('does not report a rejected cancellation as success', () => {
    http.cancelTrip.and.returnValue(throwError(() => new Error('Conflict')));
    store.cancelTrip(trip.id, { reason: 'Operational incident' });
    expect(store.actionError()).toBe('Conflict');
    expect(store.actionSuccess()).toBeNull();
    expect(store.processingTripId()).toBeNull();
  });

  it('does not claim receipt after a message is accepted by HTTP', () => {
    http.sendMessage.and.returnValue(of({ tripId: trip.id, target: 'both' }));
    store.sendMessage(trip.id, { target: 'both', message: 'Contact support' });
    expect(store.actionSuccess()).toContain('recepción no confirmada');
  });

  it('rejoins the watched room after authenticated connection and reconnect', () => {
    store.enterMonitor();
    store.watchTrip(trip.id);
    TestBed.tick();
    expect(realtime.connect).toHaveBeenCalledWith('test-token');
    expect(realtime.joinTripRoom).not.toHaveBeenCalled();
    statuses.next('connected');
    expect(realtime.joinTripRoom).toHaveBeenCalledWith(trip.id);
    statuses.next('disconnected');
    statuses.next('connected');
    expect(realtime.joinTripRoom).toHaveBeenCalledTimes(2);
    store.leaveMonitor();
    statuses.next('connected');
    expect(realtime.joinTripRoom).toHaveBeenCalledTimes(2);
  });
});
