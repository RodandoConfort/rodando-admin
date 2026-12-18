import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ReportsHttp } from './reports.http';
import { ReportsStore } from './reports.store';
import { VehicleUsageReport } from './reports.models';

describe('ReportsStore vehicle reports', () => {
  let store: ReportsStore;
  let api: jasmine.SpyObj<ReportsHttp>;
  const result: VehicleUsageReport = {
    period: { from: '2026-12-01', to: '2026-12-18' },
    limit: 20,
    items: [
      {
        vehicleId: 'test',
        vehicleLabel: 'Test',
        completedTrips: 2,
        totalKm: 15,
        totalMinutes: 50,
        grossRevenue: 120,
      },
    ],
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<ReportsHttp>('ReportsHttp', ['getVehicleUsage']);
    TestBed.configureTestingModule({
      providers: [ReportsStore, { provide: ReportsHttp, useValue: api }],
    });
    store = TestBed.inject(ReportsStore);
  });

  it('exposes the report and its computed series after the request completes', () => {
    const pending = new Subject<VehicleUsageReport>();
    api.getVehicleUsage.and.returnValue(pending);
    store.enterVehicles();
    expect(store.loading()).toBeTrue();
    expect(api.getVehicleUsage).toHaveBeenCalledWith(store.query());
    pending.next(result);
    pending.complete();
    expect(store.vehicleUsage()).toEqual(result.items);
    expect(store.loading()).toBeFalse();
  });

  it('surfaces an error and recovers without a reload of the page', () => {
    api.getVehicleUsage.and.returnValue(throwError(() => new Error('Forbidden')));
    store.enterVehicles();
    expect(store.error()).toBe('Forbidden');
    expect(store.loading()).toBeFalse();
    api.getVehicleUsage.and.returnValue(of(result));
    store.enterVehicles();
    expect(store.error()).toBeNull();
    expect(store.vehicleUsage()).toEqual(result.items);
  });
});
