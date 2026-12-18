import { TestBed } from '@angular/core/testing';
import { NEVER, throwError } from 'rxjs';
import { AdminDashboardHttp } from './admin-dashboard.http';
import { AdminDashboardStore } from './admin-dashboard.store';

describe('AdminDashboardStore request coordination', () => {
  let store: AdminDashboardStore;
  let api: jasmine.SpyObj<AdminDashboardHttp>;
  beforeEach(() => {
    api = jasmine.createSpyObj<AdminDashboardHttp>('AdminDashboardHttp', [
      'getOverview',
      'getFinanceTimeSeries',
      'getTripStatusSummary',
      'getDriverPerformance',
      'getVehicleUsage',
      'getPassengerUsage',
      'getSettlementDataQuality',
    ]);
    api.getOverview.and.returnValue(NEVER);
    api.getFinanceTimeSeries.and.returnValue(NEVER);
    api.getTripStatusSummary.and.returnValue(NEVER);
    api.getDriverPerformance.and.returnValue(NEVER);
    api.getVehicleUsage.and.returnValue(NEVER);
    api.getPassengerUsage.and.returnValue(NEVER);
    api.getSettlementDataQuality.and.returnValue(NEVER);
    TestBed.configureTestingModule({
      providers: [AdminDashboardStore, { provide: AdminDashboardHttp, useValue: api }],
    });
    store = TestBed.inject(AdminDashboardStore);
  });
  it('requests all dashboard data with the same preset and top-five limits', () => {
    store.setPreset('last_7_days');
    const query = store.query();
    expect(query.preset).toBe('last_7_days');
    expect(store.loading()).toBeTrue();
    expect(api.getOverview).toHaveBeenCalledOnceWith(query);
    expect(api.getFinanceTimeSeries).toHaveBeenCalledOnceWith(query);
    expect(api.getTripStatusSummary).toHaveBeenCalledOnceWith(query);
    expect(api.getDriverPerformance).toHaveBeenCalledOnceWith(query, 5);
    expect(api.getVehicleUsage).toHaveBeenCalledOnceWith(query, 5);
    expect(api.getPassengerUsage).toHaveBeenCalledOnceWith(query, 5);
    expect(api.getSettlementDataQuality).toHaveBeenCalledOnceWith(query);
  });
  it('propagates report failures without presenting partial data as complete', () => {
    api.getOverview.and.returnValue(throwError(() => new Error('Unavailable')));
    store.enterDashboard();
    expect(store.error()).toBe('Unavailable');
    expect(store.loading()).toBeFalse();
    expect(store.hasData()).toBeFalse();
    store.clearError();
    expect(store.error()).toBeNull();
  });
});
