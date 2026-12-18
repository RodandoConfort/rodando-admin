import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { AdminTripsHttp } from './admin-trips-http.service';
import { AuthStore } from '../../../core/auth/auth.store';
import { SessionType } from '../../../core/auth/auth.models';
import { AlertService } from '../../../core/notifications/alert.service';
import { authTokenInterceptor } from '../../../core/interceptors/auth-token.interceptor';
import { apiErrorInterceptor } from '../../../core/interceptors/api-error.interceptor';
import { authInterceptor } from '../../../core/interceptors/auth.interceptor';
import { Observable, of, throwError } from 'rxjs';
import { AppApiError } from '../../../core/api/api-error.mapper';

describe('AdminTripsHttp contracts', () => {
  let service: AdminTripsHttp;
  let http: HttpTestingController;
  let auth: jasmine.SpyObj<AuthStore>;
  const url = 'https://api.invalid/admin/trips';
  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthStore>('AuthStore', [
      'accessToken',
      'forceRefreshSilently',
      'redirectToLogin',
    ]);
    auth.accessToken.and.returnValue('old-token');
    TestBed.configureTestingModule({
      providers: [
        AdminTripsHttp,
        provideHttpClient(
          withInterceptors([authTokenInterceptor, apiErrorInterceptor, authInterceptor]),
        ),
        { provide: AuthStore, useValue: auth },
        { provide: AlertService, useValue: jasmine.createSpyObj('AlertService', ['error']) },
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
    const actions: { path: string; payload: object; request: Observable<unknown> }[] = [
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
  it('serializes combined filters and preserves pagination and timeline response envelopes', () => {
    const meta = {
      total: 31,
      page: 2,
      limit: 25,
      pageCount: 2,
      hasNext: false,
      hasPrev: true,
      nextPage: null,
      prevPage: 1,
    };
    service
      .getTrips({
        page: 2,
        limit: 25,
        status: 'assigning',
        onlyActive: true,
        onlyStuck: true,
        search: ' driver ',
        paymentMode: 'cash',
        passengerId: 'p',
        driverId: 'd',
        vehicleId: 'v',
        requestedFrom: '2026-01-01',
        requestedTo: '2026-01-02',
      })
      .subscribe((result) => {
        expect(result.meta).toEqual(meta);
        expect(result.items.length).toBe(1);
      });
    const list = http.expectOne((req) => req.url === url);
    expect(list.request.method).toBe('GET');
    const params = {
      page: '2',
      limit: '25',
      status: 'assigning',
      onlyActive: 'true',
      onlyStuck: 'true',
      q: 'driver',
      paymentMode: 'cash',
      passengerId: 'p',
      driverId: 'd',
      vehicleId: 'v',
      requestedFrom: '2026-01-01',
      requestedTo: '2026-01-02',
    };
    expect(list.request.params.keys().sort()).toEqual(Object.keys(params).sort());
    for (const [key, value] of Object.entries(params))
      expect(list.request.params.get(key)).toBe(value);
    list.flush({ success: true, message: 'OK', data: [{ id: 'test' }], meta });
    service.getTripById('test').subscribe((result) => expect(result.id).toBe('test'));
    http.expectOne(url + '/test').flush({ success: true, message: 'OK', data: { id: 'test' } });
    const event = {
      id: 'event',
      tripId: 'test',
      eventType: 'admin_action_issued',
      occurredAt: '2026-01-01',
      metadata: { action: 'cancel' },
    };
    service.getTripEvents('test').subscribe((result) => expect(result[0]).toEqual(event));
    http.expectOne(url + '/test/events').flush({ success: true, message: 'OK', data: [event] });
  });

  it('omits null filters, retains false stuck and serializes zero completion values', () => {
    service
      .getTrips({ page: 1, limit: 10, search: '  ', onlyActive: null, onlyStuck: false })
      .subscribe();
    const list = http.expectOne((req) => req.url === url);
    expect(list.request.params.keys()).toEqual(['onlyStuck']);
    expect(list.request.params.get('onlyStuck')).toBe('false');
    list.flush({ success: true, message: 'OK', data: [], meta: { total: 0 } });
    const payload = {
      targetStatus: 'completed' as const,
      reason: 'Incident',
      actualDistanceKm: 0,
      actualDurationMin: 0,
      fareTotal: 0,
    };
    service.overrideStatus('test', payload).subscribe();
    const request = http.expectOne(url + '/test/actions/override-status');
    expect(request.request.body).toEqual(payload);
    request.flush({
      success: true,
      message: 'OK',
      data: { id: 'test', currentStatus: 'completed' },
    });
  });

  it('unwraps the typed message dispatch receipt independently of delivery', () => {
    service.sendMessage('test', { target: 'both', message: 'Support' }).subscribe((receipt) => {
      expect(receipt).toEqual({ tripId: 'test', target: 'both' });
    });
    http.expectOne(url + '/test/actions/send-message').flush({
      success: true,
      message: 'Admin message sent',
      data: { tripId: 'test', target: 'both' },
    });
  });

  for (const status of [403, 409]) {
    it(
      'preserves mapped HTTP ' + status + ' without refreshing credentials or replaying a command',
      () => {
        const errors: AppApiError[] = [];
        service
          .cancelTrip('test', { reason: 'Incident' })
          .subscribe({ error: (error: AppApiError) => errors.push(error) });
        const request = http.expectOne(url + '/test/actions/cancel');
        expect(request.request.headers.get('Authorization')).toBe('Bearer old-token');
        request.flush({ success: false, message: 'Denied' }, { status, statusText: 'Rejected' });
        expect(errors[0].status).toBe(status);
        expect(auth.forceRefreshSilently).not.toHaveBeenCalled();
        expect(auth.redirectToLogin).not.toHaveBeenCalled();
        http.expectNone(url + '/test/actions/cancel');
      },
    );
  }

  it('uses the existing one-time auth refresh for a guard-level 401', () => {
    auth.forceRefreshSilently.and.returnValue(
      of({
        accessToken: 'new-token',
        sessionType: SessionType.Web,
        accessTokenExpiresAt: 1,
        refreshTokenExpiresAt: 2,
      }),
    );
    const payload = { reason: 'Incident' };
    const success = jasmine.createSpy('success');
    service.cancelTrip('test', payload).subscribe(success);
    const first = http.expectOne(url + '/test/actions/cancel');
    first.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    const retry = http.expectOne(url + '/test/actions/cancel');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    expect(retry.request.body).toEqual(payload);
    retry.flush({ success: true, message: 'OK', data: { id: 'test' } });
    expect(auth.forceRefreshSilently).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('redirects on failed 401 refresh and does not replay the command', () => {
    auth.forceRefreshSilently.and.returnValue(
      throwError(() => ({ status: 401, message: 'Expired' })),
    );
    const error = jasmine.createSpy('error');
    service.cancelTrip('test', { reason: 'Incident' }).subscribe({ error });
    http
      .expectOne(url + '/test/actions/cancel')
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    expect(error).toHaveBeenCalledTimes(1);
    expect(auth.redirectToLogin).toHaveBeenCalledTimes(1);
    http.expectNone(url + '/test/actions/cancel');
  });
});
