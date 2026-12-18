import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { VehicleCategoriesStore } from './vehicle-categories.store';
import { VehicleCategoriesHttp } from './vehicle-categories.http';

const response = (page = 1, limit = 10) => ({
  items: [],
  message: 'OK',
  meta: {
    total: 31,
    page,
    limit,
    pageCount: Math.ceil(31 / limit),
    hasNext: true,
    hasPrev: page > 1,
  },
});

/** Exercise real store transitions with an isolated HTTP test double. */
describe('VehicleCategoriesStore list regression', () => {
  let store: VehicleCategoriesStore;
  let api: jasmine.SpyObj<VehicleCategoriesHttp>;

  beforeEach(() => {
    api = jasmine.createSpyObj<VehicleCategoriesHttp>('VehicleCategoriesHttp', ['getCategories']);
    api.getCategories.and.returnValue(of(response()));
    TestBed.configureTestingModule({
      providers: [VehicleCategoriesStore, { provide: VehicleCategoriesHttp, useValue: api }],
    });
    store = TestBed.inject(VehicleCategoriesStore);
  });

  it('forwards pagination and applies authoritative metadata', () => {
    api.getCategories.and.returnValue(of(response(2, 25)));
    store.setPage(2, 25);
    expect(api.getCategories).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 2, limit: 25 }),
    );
    expect(store.pagination().total).toBe(31);
    expect(store.pagination().page).toBe(2);
    expect(store.listLoading()).toBeFalse();
  });

  it('exposes loading and backend error, then recovers on retry', () => {
    const pending = new Subject<ReturnType<typeof response>>();
    api.getCategories.and.returnValue(pending);
    store.setPage(1, 10);
    expect(store.listLoading()).toBeTrue();
    pending.error(new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } }));
    expect(store.listError()).toBe('Forbidden');
    expect(store.listLoading()).toBeFalse();
    api.getCategories.and.returnValue(of(response()));
    store.setPage(1, 10);
    expect(store.listError()).toBeNull();
    expect(store.pagination().total).toBe(31);
  });

  it('cancels a stale request when pagination changes', () => {
    const first = new Subject<ReturnType<typeof response>>();
    const second = new Subject<ReturnType<typeof response>>();
    api.getCategories.and.returnValues(first, second);
    store.setPage(1, 10);
    store.setPage(2, 10);
    expect(first.observed).toBeFalse();
    second.next(response(2, 10));
    second.complete();
    first.next(response(1, 10));
    expect(store.pagination().page).toBe(2);
    expect(store.listLoading()).toBeFalse();
  });

  it('debounces search, trims the input and resets pagination', fakeAsync(() => {
    store.setPage(3, 10);
    api.getCategories.calls.reset();
    store.searchCategories('initial');
    tick(150);
    store.searchCategories(' latest ');
    tick(299);
    expect(api.getCategories).not.toHaveBeenCalled();
    tick(1);
    expect(api.getCategories).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({
        page: 1,
        name: 'latest',
      }),
    );
  }));
});
