import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { UsersHttp } from '../../users/data-access/users.http';
import { DriversHttp } from './drivers.http';
import { DriversStore } from './drivers.store';

describe('DriversStore list regression', () => {
  let api: jasmine.SpyObj<DriversHttp>;
  const response = {
    items: [],
    message: 'OK',
    meta: { total: 25, page: 1, limit: 10, pageCount: 3, hasNext: true, hasPrev: false },
  };
  beforeEach(() => {
    api = jasmine.createSpyObj<DriversHttp>('DriversHttp', ['getDrivers']);
    api.getDrivers.and.returnValue(of(response));
    TestBed.configureTestingModule({
      providers: [
        DriversStore,
        { provide: DriversHttp, useValue: api },
        { provide: UsersHttp, useValue: {} },
      ],
    });
  });
  it('resets pagination for the explicit false approval filter', () => {
    const store = TestBed.inject(DriversStore);
    store.setPage(2, 10);
    store.setApprovedFilter(false);
    expect(api.getDrivers).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 1, limit: 10, isApproved: false }),
    );
    expect(store.pagination().total).toBe(25);
    expect(store.loading()).toBeFalse();
  });
  it('exposes HTTP errors and can retry the current query', () => {
    const store = TestBed.inject(DriversStore);
    api.getDrivers.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })),
    );
    store.enterDriversList();
    expect(store.error()).toBe('Forbidden');
    expect(store.loading()).toBeFalse();
    api.getDrivers.and.returnValue(of(response));
    store.reloadDrivers();
    expect(store.error()).toBeNull();
    expect(store.pagination().total).toBe(25);
  });
});
