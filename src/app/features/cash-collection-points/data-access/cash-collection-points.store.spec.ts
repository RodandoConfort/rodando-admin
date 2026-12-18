import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { CashCollectionPointsStore } from './cash-collection-points.store';
import { CashCollectionPointsHttp } from './cash-collection-points.http';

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
describe('CashCollectionPointsStore list regression', () => {
  let store: CashCollectionPointsStore;
  let api: jasmine.SpyObj<CashCollectionPointsHttp>;

  beforeEach(() => {
    api = jasmine.createSpyObj<CashCollectionPointsHttp>('CashCollectionPointsHttp', ['getPoints']);
    api.getPoints.and.returnValue(of(response()));
    TestBed.configureTestingModule({
      providers: [CashCollectionPointsStore, { provide: CashCollectionPointsHttp, useValue: api }],
    });
    store = TestBed.inject(CashCollectionPointsStore);
  });

  it('forwards pagination and applies authoritative metadata', () => {
    api.getPoints.and.returnValue(of(response(2, 25)));
    store.setPage(2, 25);
    expect(api.getPoints).toHaveBeenCalledWith(jasmine.objectContaining({ page: 2, limit: 25 }));
    expect(store.pagination().total).toBe(31);
    expect(store.pagination().page).toBe(2);
    expect(store.listLoading()).toBeFalse();
  });

  it('exposes loading and backend error, then recovers on retry', () => {
    const pending = new Subject<ReturnType<typeof response>>();
    api.getPoints.and.returnValue(pending);
    store.setPage(1, 10);
    expect(store.listLoading()).toBeTrue();
    pending.error(new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } }));
    expect(store.listError()).toBe('Forbidden');
    expect(store.listLoading()).toBeFalse();
    api.getPoints.and.returnValue(of(response()));
    store.setPage(1, 10);
    expect(store.listError()).toBeNull();
    expect(store.pagination().total).toBe(31);
  });

  it('cancels a stale request when pagination changes', () => {
    const first = new Subject<ReturnType<typeof response>>();
    const second = new Subject<ReturnType<typeof response>>();
    api.getPoints.and.returnValues(first, second);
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
    api.getPoints.calls.reset();
    store.searchPoints('initial');
    tick(150);
    store.searchPoints(' latest ');
    tick(299);
    expect(api.getPoints).not.toHaveBeenCalled();
    tick(1);
    expect(api.getPoints).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({
        page: 1,
        search: 'latest',
      }),
    );
  }));
});
