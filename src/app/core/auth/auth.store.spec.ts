import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, throwError } from 'rxjs';
import { AlertService } from '../notifications/alert.service';
import { AuthHttp } from './auth.http';
import { AuthStorageService } from './auth-storage.service';
import { AuthStore } from './auth.store';
import { LoginResponse, SessionType, UserType } from './auth.models';

describe('AuthStore session regression', () => {
  let store: AuthStore;
  let api: jasmine.SpyObj<AuthHttp>;
  let storage: jasmine.SpyObj<AuthStorageService>;

  beforeEach(() => {
    api = jasmine.createSpyObj<AuthHttp>('AuthHttp', ['login', 'refresh', 'logout']);
    storage = jasmine.createSpyObj<AuthStorageService>('AuthStorageService', [
      'getSnapshot',
      'setSnapshot',
      'clearSnapshot',
    ]);
    storage.getSnapshot.and.returnValue(null);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthHttp, useValue: api },
        { provide: AuthStorageService, useValue: storage },
        { provide: AlertService, useValue: jasmine.createSpyObj('AlertService', ['success']) },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
      ],
    });
    store = TestBed.inject(AuthStore);
  });

  afterEach(() => store.clearSession());

  it('shares a single refresh between simultaneous callers and persists only the snapshot', () => {
    const refresh = new Subject<LoginResponse>();
    api.refresh.and.returnValue(refresh);
    const a = store.forceRefreshSilently();
    const b = store.forceRefreshSilently();
    expect(b).toBe(a);
    a.subscribe();
    b.subscribe();
    expect(api.refresh).toHaveBeenCalledTimes(1);
    const response: LoginResponse = {
      accessToken: 'synthetic-token',
      sessionType: SessionType.Web,
      userType: UserType.Admin,
      accessTokenExpiresAt: Date.now() + 120000,
      refreshTokenExpiresAt: Date.now() + 360000,
      user: { id: 'synthetic-admin', userType: UserType.Admin },
    };
    refresh.next(response);
    refresh.complete();
    expect(store.isAuthenticated()).toBeTrue();
    expect(store.isAdmin()).toBeTrue();
    expect(storage.setSnapshot).toHaveBeenCalled();
    expect(storage.setSnapshot.calls.mostRecent().args[0]).not.toEqual(
      jasmine.objectContaining({ accessToken: response.accessToken }),
    );
  });

  it('clears the session when refresh is rejected', () => {
    api.refresh.and.returnValue(throwError(() => new Error('Expired')));
    store.forceRefreshSilently().subscribe({ error: () => undefined });
    expect(store.status()).toBe('unauthenticated');
    expect(store.accessToken()).toBeNull();
    expect(storage.clearSnapshot).toHaveBeenCalled();
  });
});
