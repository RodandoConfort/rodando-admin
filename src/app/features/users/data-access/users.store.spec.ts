import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { UsersStore } from './users.store';
import { UsersHttp } from './users.http';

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
describe('UsersStore list regression', () => {
  let store: UsersStore;
  let api: jasmine.SpyObj<UsersHttp>;

  beforeEach(() => {
    api = jasmine.createSpyObj<UsersHttp>('UsersHttp', ['getUsers']);
    api.getUsers.and.returnValue(of(response()));
    TestBed.configureTestingModule({
      providers: [UsersStore, { provide: UsersHttp, useValue: api }],
    });
    store = TestBed.inject(UsersStore);
  });

  it('forwards pagination and applies authoritative metadata', () => {
    api.getUsers.and.returnValue(of(response(2, 25)));
    store.setPage(2, 25);
    expect(api.getUsers).toHaveBeenCalledWith(jasmine.objectContaining({ page: 2, limit: 25 }));
    expect(store.pagination().total).toBe(31);
    expect(store.pagination().page).toBe(2);
    expect(store.listLoading()).toBeFalse();
  });

  it('exposes loading and backend error, then recovers on retry', () => {
    const pending = new Subject<ReturnType<typeof response>>();
    api.getUsers.and.returnValue(pending);
    store.setPage(1, 10);
    expect(store.listLoading()).toBeTrue();
    pending.error(new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } }));
    expect(store.listError()).toBe('Forbidden');
    expect(store.listLoading()).toBeFalse();
    api.getUsers.and.returnValue(of(response()));
    store.setPage(1, 10);
    expect(store.listError()).toBeNull();
    expect(store.pagination().total).toBe(31);
  });

  it('cancels a stale request when pagination changes', () => {
    const first = new Subject<ReturnType<typeof response>>();
    const second = new Subject<ReturnType<typeof response>>();
    api.getUsers.and.returnValues(first, second);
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
    api.getUsers.calls.reset();
    store.searchUsers('initial');
    tick(150);
    store.searchUsers(' latest ');
    tick(299);
    expect(api.getUsers).not.toHaveBeenCalled();
    tick(1);
    expect(api.getUsers).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({
        page: 1,
        search: 'latest',
      }),
    );
  }));
});
