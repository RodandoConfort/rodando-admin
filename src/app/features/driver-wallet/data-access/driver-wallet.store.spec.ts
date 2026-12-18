import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { DriverWalletHttp } from './driver-wallet.http';
import { DriverWalletStore } from './driver-wallet.store';
import { DriverWallet, AdminDriverWalletTopupResponse } from './driver-wallet.models';

describe('DriverWalletStore regression', () => {
  let store: DriverWalletStore;
  let api: jasmine.SpyObj<DriverWalletHttp>;
  const wallet: DriverWallet = {
    id: 'test-wallet',
    driverId: 'test-driver',
    status: 'active',
    currency: 'CUP',
    currentWalletBalance: 100,
    heldWalletBalance: 0,
    totalEarnedFromTrips: 200,
    minPayoutThreshold: 50,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
    lastUpdated: '2026-12-01',
  };
  beforeEach(() => {
    api = jasmine.createSpyObj<DriverWalletHttp>('DriverWalletHttp', [
      'getWalletByDriverId',
      'getMovementsByDriverId',
      'topup',
    ]);
    api.getWalletByDriverId.and.returnValue(of(wallet));
    api.getMovementsByDriverId.and.returnValue(
      of({
        items: [],
        message: 'OK',
        meta: { total: 0, page: 1, limit: 10, pageCount: 0, hasNext: false, hasPrev: false },
      }),
    );
    TestBed.configureTestingModule({
      providers: [DriverWalletStore, { provide: DriverWalletHttp, useValue: api }],
    });
    store = TestBed.inject(DriverWalletStore);
  });

  it('loads a wallet and its own movements', () => {
    store.loadWallet(wallet.driverId);
    expect(store.wallet()).toEqual(wallet);
    expect(store.walletLoading()).toBeFalse();
    expect(api.getMovementsByDriverId).toHaveBeenCalledWith(
      wallet.driverId,
      store.movementsQuery(),
    );
  });

  it('coalesces duplicate topups while pending and reconciles balance through HTTP', () => {
    store.loadWallet(wallet.driverId);
    const pending = new Subject<AdminDriverWalletTopupResponse>();
    api.topup.and.returnValue(pending);
    const payload = {
      collectionPointId: 'test-point',
      collectedByUserId: 'test-admin',
      amount: '25',
    };
    store.topupWallet(payload);
    store.topupWallet(payload);
    expect(api.topup).toHaveBeenCalledOnceWith(wallet.driverId, payload);
    expect(store.topupSaving()).toBeTrue();
    api.getWalletByDriverId.and.returnValue(of({ ...wallet, currentWalletBalance: 125 }));
    pending.next({
      driverId: wallet.driverId,
      walletId: wallet.id,
      cashCollectionRecordId: 'r',
      transactionId: 't',
      walletMovementId: 'm',
      status: 'completed',
      currency: 'CUP',
      amount: '25',
      previousBalance: '100',
      newBalance: '125',
    });
    pending.complete();
    expect(store.wallet()?.currentWalletBalance).toBe(125);
    expect(store.topupSaving()).toBeFalse();
  });

  it('preserves the wallet state on rejected topup', () => {
    store.loadWallet(wallet.driverId);
    api.topup.and.returnValue(throwError(() => new Error('Rejected')));
    store.topupWallet({
      collectionPointId: 'test-point',
      collectedByUserId: 'test-admin',
      amount: '25',
    });
    expect(store.topupError()).toBe('Rejected');
    expect(store.wallet()?.currentWalletBalance).toBe(100);
    expect(store.topupSaving()).toBeFalse();
  });
});
