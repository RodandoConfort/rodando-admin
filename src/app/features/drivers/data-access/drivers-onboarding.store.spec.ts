import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { UsersHttp } from '../../users/data-access/users.http';
import { DriversHttp } from './drivers.http';
import { DriversStore } from './drivers.store';

/** Verify that draft transitions never call the profile API before final confirmation. */
describe('DriversStore onboarding transitions', () => {
  const account = { id: 'user-test', name: 'Test driver', phoneNumber: '+5350000000' };
  const createUser = jasmine.createSpy('createUser');
  const updateUser = jasmine.createSpy('updateUser');
  const createDriverProfile = jasmine.createSpy('createDriverProfile');
  const lookupOnboardingUser = jasmine.createSpy('lookupOnboardingUser');

  beforeEach(() => {
    createUser.calls.reset();
    updateUser.calls.reset();
    createDriverProfile.calls.reset();
    lookupOnboardingUser.calls.reset();
    createUser.and.returnValue(of(account));
    updateUser.and.returnValue(of({ ...account, name: 'Updated driver' }));
    createDriverProfile.and.returnValue(of({ id: 'profile-test' }));
    lookupOnboardingUser.and.returnValue(of(account));
    TestBed.configureTestingModule({
      providers: [
        DriversStore,
        { provide: UsersHttp, useValue: { createUser, updateUser } },
        { provide: DriversHttp, useValue: { createDriverProfile, lookupOnboardingUser } },
      ],
    });
  });

  const accountForm = { name: 'Test driver', phoneNumber: '50000000', password: 'synthetic-test-password' };
  const profileForm = {
    driverLicenseNumber: 'DEV-TEST',
    driverLicenseExpirationDate: new Date(2099, 11, 30),
    backgroundCheckStatus: 'approved',
    backgroundCheckDate: new Date(2026, 11, 11),
    isApproved: true,
    driverStatus: 'active',
    paidPriorityUntil: null,
    emergencyContactName: 'Synthetic contact',
    emergencyContactPhoneNumber: '50000001',
    emergencyContactRelationship: 'Familiar',
  };
  const vehicleForm = { vehicleTypeId: 'vehicle-test', plateNumber: 'DEVTEST', make: 'Test', model: 'Car', year: 2025 };

  it('advances through the profile and vehicle drafts without posting prematurely', () => {
    const store = TestBed.inject(DriversStore);
    store.submitUserStep(accountForm);
    expect(store.currentStepIndex()).toBe(1);
    expect(store.userDraft()?.['password']).toBeUndefined();
    store.submitDriverProfileStep(profileForm);
    expect(store.currentStepIndex()).toBe(2);
    expect(store.canGoToVehicle()).toBeTrue();
    store.submitVehicleStep(vehicleForm);
    expect(store.currentStepIndex()).toBe(3);
    expect(createDriverProfile).not.toHaveBeenCalled();
    store.finishOnboarding();
    expect(createDriverProfile).toHaveBeenCalledTimes(1);
    store.finishOnboarding();
    expect(createDriverProfile).toHaveBeenCalledTimes(1);
  });

  it('does not repeat POST or PATCH when the saved account is unchanged', () => {
    const store = TestBed.inject(DriversStore);
    store.submitUserStep(accountForm);
    store.goToStep(0);
    store.submitUserStep(accountForm);
    expect(createUser).toHaveBeenCalledTimes(1);
    expect(updateUser).not.toHaveBeenCalled();
    expect(store.currentStepIndex()).toBe(1);
    store.goToStep(0);
    store.submitUserStep({ ...accountForm, name: 'Updated driver' });
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(store.createdUser()?.name).toBe('Updated driver');
  });

  it('requires explicit recovery confirmation before entering the profile', () => {
    const store = TestBed.inject(DriversStore);
    store.lookupRecoveryUser({ phoneNumber: accountForm.phoneNumber });
    expect(store.currentStepIndex()).toBe(0);
    expect(store.createdUser()).toBeNull();
    store.confirmRecovery();
    expect(store.currentStepIndex()).toBe(1);
    expect(createUser).not.toHaveBeenCalled();
  });

  it('keeps invalid profile data on its step and prevents bypassing incomplete steps', () => {
    const store = TestBed.inject(DriversStore);
    store.goToStep(3);
    expect(store.currentStepIndex()).toBe(0);
    store.submitUserStep(accountForm);
    store.submitDriverProfileStep({ ...profileForm, isApproved: false });
    expect(store.currentStepIndex()).toBe(1);
    expect(store.onboardingError()).toBeTruthy();
    store.goToStep(3);
    expect(store.currentStepIndex()).toBe(1);
    expect(createDriverProfile).not.toHaveBeenCalled();
  });
});
