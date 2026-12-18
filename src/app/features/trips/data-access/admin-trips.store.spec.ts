import { signal } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth.store';
import { AdminRealtimeService } from '../../../core/realtime/admin-realtime.service';
import {
  AdminRealtimeConnectionStatus,
  AdminTripRealtimePayload,
  ADMIN_REALTIME_EVENTS,
} from '../../../core/realtime/admin-realtime.events';
import { PaginationMeta } from '../../../core/api/pagination.model';
import { AdminTripsHttp } from './admin-trips-http.service';
import { AdminTripsStore } from './admin-trips.store';
import { AdminTrip, AdminTripEvent } from './admin-trips.models';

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
  let token = signal<string | null>(null);
  let statuses: Subject<AdminRealtimeConnectionStatus>;

  beforeEach(() => {
    token = signal<string | null>('test-token');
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
        { provide: AuthStore, useValue: { accessToken: token } },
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
  it('suppresses duplicate joins, switches rooms and reconnects after token rotation', () => {
    store.enterMonitor();
    store.watchTrip(trip.id);
    TestBed.tick();
    statuses.next('connected');
    statuses.next('connected');
    store.watchTrip(trip.id);
    expect(realtime.joinTripRoom).toHaveBeenCalledOnceWith(trip.id);
    store.watchTrip('trip-2');
    expect(realtime.leaveTripRoom).toHaveBeenCalledOnceWith(trip.id);
    expect(realtime.joinTripRoom).toHaveBeenCalledWith('trip-2');
    token.set(null);
    TestBed.tick();
    expect(store.realtimeStatus()).toBe('error');
    token.set('new-token');
    TestBed.tick();
    expect(realtime.connect).toHaveBeenCalledWith('new-token');
    statuses.next('connected');
    expect(realtime.joinTripRoom.calls.mostRecent().args).toEqual(['trip-2']);
    store.leaveMonitor();
  });

  it('coalesces duplicate and related events while retaining an authoritative refresh', fakeAsync(() => {
    const updates = new Subject<AdminTripRealtimePayload>();
    const actions = new Subject<AdminTripRealtimePayload>();
    realtime.on.and.callFake(<T>(name: string): Observable<T> => {
      if (name === ADMIN_REALTIME_EVENTS.TRIP_UPDATED) return updates as unknown as Observable<T>;
      if (name === ADMIN_REALTIME_EVENTS.ADMIN_TRIP_ACTION_ISSUED)
        return actions as unknown as Observable<T>;
      return NEVER;
    });
    store.enterMonitor();
    store.watchTrip(trip.id);
    TestBed.tick();
    statuses.next('connected');
    http.getTrips.calls.reset();
    http.getTripById.calls.reset();
    http.getTripEvents.calls.reset();
    updates.next({ tripId: trip.id });
    updates.next({ tripId: trip.id });
    actions.next({ tripId: trip.id });
    updates.next({ tripId: 'other' });
    tick(50);
    expect(http.getTrips).toHaveBeenCalledTimes(1);
    expect(http.getTripById).toHaveBeenCalledOnceWith(trip.id);
    expect(http.getTripEvents).toHaveBeenCalledOnceWith(trip.id);
    updates.next({ tripId: 'other' });
    tick(50);
    expect(http.getTrips).toHaveBeenCalledTimes(2);
    expect(http.getTripById).toHaveBeenCalledTimes(1);
    updates.next({ tripId: trip.id });
    store.leaveMonitor();
    tick(50);
    expect(http.getTrips).toHaveBeenCalledTimes(2);
    expect(updates.observed).toBeFalse();
  }));

  it('prevents overlapping different commands and stale detail responses', () => {
    const oldDetail = new Subject<AdminTrip>();
    const result = new Subject<AdminTrip>();
    http.getTripById.and.returnValue(oldDetail);
    http.overrideStatus.and.returnValue(result);
    store.loadTripDetail(trip.id);
    store.overrideStatus(trip.id, { targetStatus: 'completed', reason: 'Incident' });
    store.sendMessage(trip.id, { target: 'both', message: 'Support' });
    store.retryMatching(trip.id, { reason: 'Incident' });
    expect(http.sendMessage).not.toHaveBeenCalled();
    expect(http.retryMatching).not.toHaveBeenCalled();
    result.next({ ...trip, currentStatus: 'completed' });
    result.complete();
    oldDetail.next(trip);
    oldDetail.complete();
    expect(store.selectedTrip()?.currentStatus).toBe('completed');
    expect(store.detailLoading()).toBeFalse();
  });

  it('never applies a late command or timeline to another trip', () => {
    const oldEvents = new Subject<AdminTripEvent[]>();
    const result = new Subject<AdminTrip>();
    http.getTripEvents.and.returnValues(oldEvents, of([]));
    http.cancelTrip.and.returnValue(result);
    store.loadTripDetail(trip.id);
    store.loadTripEvents(trip.id);
    store.cancelTrip(trip.id, { reason: 'Incident' });
    http.getTripById.and.returnValue(of({ ...trip, id: 'trip-2' }));
    store.loadTripDetail('trip-2');
    store.loadTripEvents('trip-2');
    oldEvents.next([{ id: 'old', eventType: 'old', occurredAt: null, metadata: null }]);
    result.next({ ...trip, currentStatus: 'cancelled' });
    result.complete();
    expect(store.selectedTrip()?.id).toBe('trip-2');
    expect(store.events()).toEqual([]);
  });

  for (const status of [401, 403, 409]) {
    it('handles HTTP ' + status + ' without replaying the mutation', () => {
      http.cancelTrip.and.returnValue(throwError(() => ({ status, message: 'Rejected' })));
      store.loadTripDetail(trip.id);
      store.cancelTrip(trip.id, { reason: 'Incident' });
      expect(http.cancelTrip).toHaveBeenCalledTimes(1);
      expect(store.actionSuccess()).toBeNull();
      expect(store.actionLoading()).toBeFalse();
      expect(store.processingTripId()).toBeNull();
      expect(store.actionError()).toBeTruthy();
      expect(http.getTrips).toHaveBeenCalledTimes(status === 409 ? 1 : 0);
      expect(http.getTripById).toHaveBeenCalledTimes(status === 409 ? 2 : 1);
    });
  }

  it('refreshes a conflict on a message without claiming dispatch or retrying', () => {
    http.sendMessage.and.returnValue(throwError(() => ({ status: 409, message: 'No driver' })));
    store.loadTripDetail(trip.id);
    store.sendMessage(trip.id, { target: 'both', message: 'Support' });
    expect(http.sendMessage).toHaveBeenCalledTimes(1);
    expect(store.actionSuccess()).toBeNull();
    expect(store.actionError()).toBeTruthy();
    expect(http.getTripEvents).toHaveBeenCalledOnceWith(trip.id);
  });
});
