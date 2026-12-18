import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { AdminTripsHttp } from './admin-trips-http.service';

describe('AdminTripsHttp contracts', () => {
  let service: AdminTripsHttp;
  let http: HttpTestingController;
  const url = 'https://api.invalid/admin/trips';
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AdminTripsHttp,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.invalid' },
      ],
    });
    service = TestBed.inject(AdminTripsHttp);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends the expected POST routes and bodies for all five admin commands', () => {
    const reason = { reason: 'Test incident' };
    const override = { ...reason, targetStatus: 'arriving' as const };
    const message = { target: 'both' as const, message: 'Test' };
    const actions = [
      { path: 'cancel', payload: reason, request: service.cancelTrip('test', reason) },
      { path: 'retry-matching', payload: reason, request: service.retryMatching('test', reason) },
      { path: 'mark-no-drivers', payload: reason, request: service.markNoDrivers('test', reason) },
      {
        path: 'override-status',
        payload: override,
        request: service.overrideStatus('test', override),
      },
      { path: 'send-message', payload: message, request: service.sendMessage('test', message) },
    ];
    for (const action of actions) {
      action.request.subscribe();
      const request = http.expectOne(url + '/test/actions/' + action.path);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(action.payload);
      request.flush({ success: true, message: 'OK', data: {} });
    }
  });

  it('preserves a false boolean and maps trimmed search to q', () => {
    service.getTrips({ page: 2, limit: 25, search: ' test ', onlyActive: false }).subscribe();
    const request = http.expectOne((req) => req.url === url);
    expect(request.request.params.get('q')).toBe('test');
    expect(request.request.params.get('onlyActive')).toBe('false');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({
      success: true,
      message: 'OK',
      data: [],
      meta: {
        total: 0,
        page: 2,
        limit: 25,
        pageCount: 0,
        hasNext: false,
        hasPrev: true,
        nextPage: null,
        prevPage: 1,
      },
    });
  });
});
