import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, untracked } from '@angular/core';
import { tapResponse } from '@ngrx/operators';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import {
  debounceTime,
  EMPTY,
  exhaustMap,
  pipe,
  switchMap,
  tap,
} from 'rxjs';

import { PaginationMeta } from '../../../core/api/pagination.model';
import { developmentLog } from '../../../core/diagnostics/development-log';
import { DynamicFormValue } from '../../../shared/form/dynamic-form-builder';

import { UsersHttp } from '../../users/data-access/users.http';

import { DriversHttp } from './drivers.http';
import {
  BackgroundCheckStatus,
  DriverProfile,
  DriversQuery,
  OnboardingUser,
  DriverStatus,
  SelectOption,
  UpdateDriverProfilePayload,
} from './drivers.models';

import {
  accountDraft,
  mapDriverProfileStepToPayload,
  mapDriverUserFormToCreatePayload,
  mapDriverUserFormToUpdatePayload,
} from '../config/driver-onboarding.mapper';
import { asString, normalizeCubanPhone, profileFormIssue } from '../config/driver-profile-form.utils';
import { DRIVER_PROFILE_FORM_ERRORS } from '../config/driver-profile-form.validators';

interface UpdateDriverCommand {
  id: string;
  payload: UpdateDriverProfilePayload;
}

interface DriversState {
  query: DriversQuery;
  items: readonly DriverProfile[];
  pagination: PaginationMeta;

  selected: DriverProfile | null;

  loading: boolean;
  error: string | null;

  detailLoading: boolean;
  detailError: string | null;

  updateSaving: boolean;
  updateError: string | null;
  updatedDriverProfile: DriverProfile | null;

  deletingDriverId: string | null;
  deleteError: string | null;

  currentStepIndex: number;

  userDraft: DynamicFormValue | null;
  createdUser: OnboardingUser | null;
  recoveryCandidate: OnboardingUser | null;
  recoveringUser: boolean;
  recoveryError: string | null;

  driverProfileDraft: DynamicFormValue | null;
  vehicleDraft: DynamicFormValue | null;

  vehicleTypeOptions: readonly SelectOption[];
  catalogsLoading: boolean;
  catalogsError: string | null;

  savingUser: boolean;
  savingOnboarding: boolean;
  onboardingError: string | null;
  createdDriverProfile: DriverProfile | null;
}

const EMPTY_PAGINATION_META: PaginationMeta = {
  total: 0,
  page: 1,
  limit: 10,
  pageCount: 0,
  hasNext: false,
  hasPrev: false,
  nextPage: null,
  prevPage: null,
};

const initialState: DriversState = {
  query: {
    page: 1,
    limit: 10,
  },
  items: [],
  pagination: EMPTY_PAGINATION_META,

  selected: null,

  loading: false,
  error: null,

  detailLoading: false,
  detailError: null,

  updateSaving: false,
  updateError: null,
  updatedDriverProfile: null,

  deletingDriverId: null,
  deleteError: null,

  currentStepIndex: 0,

  userDraft: null,
  createdUser: null,
  recoveryCandidate: null,
  recoveringUser: false,
  recoveryError: null,

  driverProfileDraft: null,
  vehicleDraft: null,

  vehicleTypeOptions: [],
  catalogsLoading: false,
  catalogsError: null,

  savingUser: false,
  savingOnboarding: false,
  onboardingError: null,
  createdDriverProfile: null,
};

export const DriversStore = signalStore(
  withState(initialState),

  withComputed((store) => ({
    hasItems: computed(() => store.items().length > 0),

    isEmpty: computed(
      () => !store.loading() && store.items().length === 0,
    ),

    onboardingBusy: computed(() => store.savingUser() || store.recoveringUser() || store.savingOnboarding()),

    canGoToDriverProfile: computed(() => !!store.createdUser()),

    canGoToVehicle: computed(
      () => !!store.createdUser() && !!store.driverProfileDraft(),
    ),

    canFinishOnboarding: computed(
      () =>
        !!store.createdUser() &&
        !!store.driverProfileDraft() &&
        !!store.vehicleDraft(),
    ),
  })),

  withMethods(
    (
      store,
      driversHttp = inject(DriversHttp),
      usersHttp = inject(UsersHttp),
    ) => {
      const patchQuery = (
        patch: Partial<DriversQuery>,
      ): DriversQuery => {
        const query: DriversQuery = {
          ...store.query(),
          ...patch,
        };

        patchState(store, { query });

        return query;
      };

      const loadDrivers = rxMethod<DriversQuery>(
        pipe(
          tap(() => {
            patchState(store, {
              loading: true,
              error: null,
            });
          }),
          switchMap((query) =>
            driversHttp.getDrivers(query).pipe(
              tapResponse({
                next: (response) => {
                  patchState(store, {
                    items: response.items,
                    pagination: response.meta,
                  });
                },
                error: (error: unknown) => {
                  patchState(store, {
                    error: getErrorMessage(error),
                  });
                },
                finalize: () => {
                  patchState(store, {
                    loading: false,
                  });
                },
              }),
            ),
          ),
        ),
      );

      const loadDriverDetail = rxMethod<string>(
        pipe(
          tap(() => {
            patchState(store, {
              detailLoading: true,
              detailError: null,
              selected: null,
            });
          }),
          switchMap((id) =>
            driversHttp.getDriverById(id).pipe(
              tapResponse({
                next: (driverProfile) => {
                  patchState(store, {
                    selected: driverProfile,
                  });
                },
                error: (error: unknown) => {
                  patchState(store, {
                    detailError: getErrorMessage(error),
                  });
                },
                finalize: () => {
                  patchState(store, {
                    detailLoading: false,
                  });
                },
              }),
            ),
          ),
        ),
      );

      const updateDriver = rxMethod<UpdateDriverCommand>(
        pipe(
          tap(() => {
            patchState(store, {
              updateSaving: true,
              updateError: null,
              updatedDriverProfile: null,
            });
          }),
          exhaustMap(({ id, payload }) =>
            driversHttp.updateDriverProfile(id, payload).pipe(
              tapResponse({
                next: (updatedProfile) => {
                  patchState(store, {
                    selected: updatedProfile,
                    updatedDriverProfile: updatedProfile,
                    items: store.items().map((item) =>
                      item.id === updatedProfile.id
                        ? updatedProfile
                        : item,
                    ),
                  });
                },
                error: (error: unknown) => {
                  patchState(store, {
                    updateError: getErrorMessage(error),
                  });
                },
                finalize: () => {
                  patchState(store, {
                    updateSaving: false,
                  });
                },
              }),
            ),
          ),
        ),
      );

      const deleteDriver = rxMethod<string>(
        pipe(
          tap((id) => {
            patchState(store, {
              deletingDriverId: id,
              deleteError: null,
            });
          }),
          exhaustMap((id) =>
            driversHttp.deleteDriverProfile(id).pipe(
              tapResponse({
                next: () => {
                  patchState(store, {
                    items: store.items().filter(
                      (item) => item.id !== id,
                    ),
                    selected:
                      store.selected()?.id === id
                        ? null
                        : store.selected(),
                  });
                },
                error: (error: unknown) => {
                  patchState(store, {
                    deleteError: getErrorMessage(error),
                  });
                },
                finalize: () => {
                  patchState(store, {
                    deletingDriverId: null,
                  });
                },
              }),
            ),
          ),
        ),
      );

      const searchDrivers = rxMethod<string>(
        pipe(
          debounceTime(300),
          tap((term) => {
            const query = patchQuery({
              page: 1,
              search: term.trim() || undefined,
            });

            loadDrivers(query);
          }),
        ),
      );

      /** Load the vehicle catalog and report availability without logging catalog data. */
      const loadVehicleTypeOptions = rxMethod<void>(
        pipe(
          tap(() => {
            patchState(store, {
              catalogsLoading: true,
              catalogsError: null,
            });
            developmentLog('driver-onboarding', 'catalog.request');
          }),
          exhaustMap(() =>
            driversHttp.getVehicleTypeOptions().pipe(
              tapResponse({
                next: (items) => {
                  developmentLog('driver-onboarding', 'catalog.loaded', { count: items.length });
                  patchState(store, {
                    vehicleTypeOptions: items.map((item) => ({
                      label: item.name,
                      value: item.id,
                    })),
                  });
                },
                error: (error: unknown) => {
                  patchState(store, {
                    catalogsError: getErrorMessage(error),
                  });
                  traceRequestError('catalog.failed', error);
                },
                finalize: () => {
                  patchState(store, {
                    catalogsLoading: false,
                  });
                },
              }),
            ),
          ),
        ),
      );

      /** Create or edit the account, retaining only server-confirmed identity in state. */
      const submitUserStep = rxMethod<DynamicFormValue>(
        pipe(
          exhaustMap((value) => {
            if (store.onboardingBusy() || store.createdDriverProfile()) {
              developmentLog('driver-onboarding', 'account.submit-blocked', { busy: store.onboardingBusy(), finished: !!store.createdDriverProfile() }, true);
              return EMPTY;
            }
            const phone = normalizeCubanPhone(value['phoneNumber']);
            const name = asString(value['name']);
            if (!phone || !name) {
              patchState(store, { onboardingError: 'Introduce nombre y teléfono válidos.' });
              developmentLog('driver-onboarding', 'account.invalid', { validName: !!name, validPhone: !!phone }, true);
              return EMPTY;
            }
            const createdUser = store.createdUser();
            // A repeated save must never send another PATCH for unchanged identity.
            if (createdUser && asString(createdUser.name) === name &&
                normalizeCubanPhone(createdUser.phoneNumber) === phone) {
              patchState(store, { onboardingError: null, currentStepIndex: 1 });
              developmentLog('driver-onboarding', 'account.unchanged', { target: 1 });
              return EMPTY;
            }
            patchState(store, {
              savingUser: true,
              onboardingError: null,
              recoveryCandidate: null,
              recoveryError: null,
            });
            const startedAt = Date.now();
            developmentLog('driver-onboarding', 'account.request', { operation: createdUser ? 'update' : 'create' });
            const request = createdUser
              ? usersHttp.updateUser(createdUser.id, mapDriverUserFormToUpdatePayload(value))
              : usersHttp.createUser(mapDriverUserFormToCreatePayload(value));
            return request.pipe(
              tapResponse({
                next: (user) => {
                  if (!user?.id) {
                    patchState(store, { onboardingError: 'El servidor no devolvió el identificador de usuario. Comprueba si existe mediante recuperación.' });
                    developmentLog('driver-onboarding', 'account.response-invalid', {}, true);
                    return;
                  }
                  patchState(store, {
                    userDraft: accountDraft(user),
                    createdUser: user,
                    currentStepIndex: 1,
                  });
                  developmentLog('driver-onboarding', 'account.saved', { target: 1, elapsedMs: Date.now() - startedAt });
                },
                error: (error: unknown) => {
                  traceRequestError('account.failed', error);
                  patchState(store, { onboardingError: getErrorMessage(error) });
                },
                finalize: () => {
                  patchState(store, { savingUser: false });
                  developmentLog('driver-onboarding', 'account.request-ended', { elapsedMs: Date.now() - startedAt });
                },
              }),
            );
          }),
        ),
      );

      /** Lookup is read-only; no account is selected until the administrator confirms it. */
      const lookupRecoveryUser = rxMethod<DynamicFormValue>(
        pipe(
          exhaustMap((value) => {
            if (store.onboardingBusy() || store.createdUser()) return EMPTY;
            const phone = normalizeCubanPhone(value['phoneNumber']);
            if (!phone) {
              patchState(store, { recoveryCandidate: null, recoveryError: 'Introduce un teléfono válido.' });
              return EMPTY;
            }
            patchState(store, { recoveringUser: true, recoveryCandidate: null, recoveryError: null });
            developmentLog('driver-onboarding', 'recovery.request');
            return driversHttp.lookupOnboardingUser(phone).pipe(
              tapResponse({
                next: (user) => {
                  if (!user?.id) {
                    patchState(store, { recoveryError: 'Respuesta de recuperación incompleta.' });
                    developmentLog('driver-onboarding', 'recovery.response-invalid', {}, true);
                    return;
                  }
                  patchState(store, { recoveryCandidate: user });
                  developmentLog('driver-onboarding', 'recovery.found');
                },
                error: (error: unknown) => {
                  traceRequestError('recovery.failed', error);
                  patchState(store, { recoveryError: getRecoveryError(error) });
                },
                finalize: () => patchState(store, { recoveringUser: false }),
              }),
            );
          }),
        ),
      );

      /** Submit the existing profile + vehicle transaction only once per successful wizard. */
      const finishOnboarding = rxMethod<void>(
        pipe(
          exhaustMap(() => {
            if (store.onboardingBusy() || store.createdDriverProfile()) {
              developmentLog('driver-onboarding', 'finish.blocked', { busy: store.onboardingBusy(), finished: !!store.createdDriverProfile() }, true);
              return EMPTY;
            }
            const user = store.createdUser();
            const profileDraft = store.driverProfileDraft();
            const vehicleDraft = store.vehicleDraft();

            if (!user || !profileDraft || !vehicleDraft) {
              patchState(store, { onboardingError: 'Completa todos los pasos antes de confirmar el onboarding.' });
              developmentLog('driver-onboarding', 'finish.incomplete', { account: !!user, profile: !!profileDraft, vehicle: !!vehicleDraft }, true);
              return EMPTY;
            }

            const issue = profileFormIssue(profileDraft);
            if (issue) {
              patchState(store, { onboardingError: DRIVER_PROFILE_FORM_ERRORS[issue] });
              developmentLog('driver-onboarding', 'finish.invalid-profile', { issue }, true);
              return EMPTY;
            }

            patchState(store, { savingOnboarding: true, onboardingError: null });
            const payload = mapDriverProfileStepToPayload(user.id, profileDraft, vehicleDraft);
            const startedAt = Date.now();
            developmentLog('driver-onboarding', 'finish.request', { hasVehicle: !!payload.initialVehicle });
            return driversHttp.createDriverProfile(payload).pipe(
              tapResponse({
                next: (createdProfile) => {
                  if (!createdProfile?.id) {
                    patchState(store, { onboardingError: 'El servidor no devolvió el identificador del perfil. Revisa el listado antes de reintentar.' });
                    developmentLog('driver-onboarding', 'finish.response-invalid', {}, true);
                    return;
                  }
                  developmentLog('driver-onboarding', 'finish.saved', { elapsedMs: Date.now() - startedAt });
                  patchState(store, {
                    createdDriverProfile: createdProfile,
                    selected: createdProfile,
                    items: [createdProfile, ...store.items().filter((item) => item.id !== createdProfile.id)],
                  });
                },
                error: (error: unknown) => {
                  traceRequestError('finish.failed', error);
                  patchState(store, { onboardingError: getErrorMessage(error) });
                },
                finalize: () => {
                  patchState(store, { savingOnboarding: false });
                  developmentLog('driver-onboarding', 'finish.request-ended', { elapsedMs: Date.now() - startedAt });
                },
              }),
            );
          }),
        ),
      );

      return {
        loadDrivers,
        loadDriverDetail,
        updateDriver,
        deleteDriver,
        searchDrivers,
        loadVehicleTypeOptions,
        submitUserStep,
        lookupRecoveryUser,
        finishOnboarding,

        /** Reuse only an explicitly confirmed, backend-validated recovery result. */
        confirmRecovery(): void {
          const user = store.recoveryCandidate();
          if (!user || store.onboardingBusy() || store.createdUser()) return;
          patchState(store, {
            createdUser: user,
            userDraft: accountDraft(user),
            recoveryCandidate: null,
            recoveryError: null,
            onboardingError: null,
            driverProfileDraft: null,
            vehicleDraft: null,
            currentStepIndex: 1,
          });
          developmentLog('driver-onboarding', 'recovery.confirmed', { target: 1 });
        },

        clearRecovery(): void {
          if (!store.onboardingBusy()) {
            patchState(store, { recoveryCandidate: null, recoveryError: null, onboardingError: null });
          }
        },

        enterDriversList(): void {
          const query = untracked(() => store.query());
          loadDrivers(query);
        },

        reloadDrivers(): void {
          const query = untracked(() => store.query());
          loadDrivers(query);
        },

        setPage(page: number, limit: number): void {
          const query = patchQuery({
            page,
            limit,
          });

          loadDrivers(query);
        },

        setBackgroundCheckStatusFilter(
          backgroundCheckStatus: BackgroundCheckStatus | null,
        ): void {
          const query = patchQuery({
            page: 1,
            backgroundCheckStatus,
          });

          loadDrivers(query);
        },

        setDriverStatusFilter(
          driverStatus: DriverStatus | null,
        ): void {
          const query = patchQuery({
            page: 1,
            driverStatus,
          });

          loadDrivers(query);
        },

        setApprovedFilter(isApproved: boolean | null): void {
          const query = patchQuery({
            page: 1,
            isApproved,
          });

          loadDrivers(query);
        },

        clearSelected(): void {
          patchState(store, {
            selected: null,
            detailError: null,
          });
        },

        clearUpdateState(): void {
          patchState(store, {
            updateError: null,
            updatedDriverProfile: null,
          });
        },

        /** Keep invalid or inconsistent profile data out of the next step. */
        submitDriverProfileStep(value: DynamicFormValue): void {
          if (store.onboardingBusy() || !store.createdUser()) {
            developmentLog('driver-onboarding', 'profile.submit-blocked', { busy: store.onboardingBusy(), account: !!store.createdUser() }, true);
            return;
          }
          const issue = profileFormIssue(value);
          if (issue) {
            patchState(store, { onboardingError: DRIVER_PROFILE_FORM_ERRORS[issue] });
            developmentLog('driver-onboarding', 'profile.invalid', { issue }, true);
            return;
          }
          patchState(store, {
            driverProfileDraft: value,
            onboardingError: null,
            currentStepIndex: 2,
          });
          developmentLog('driver-onboarding', 'profile.saved-locally', { target: 2 });
        },

        /** Retain vehicle draft only after the account and profile steps are complete. */
        submitVehicleStep(value: DynamicFormValue): void {
          if (store.onboardingBusy() || !store.canGoToVehicle()) {
            developmentLog('driver-onboarding', 'vehicle.submit-blocked', { busy: store.onboardingBusy(), profile: store.canGoToVehicle() }, true);
            return;
          }
          patchState(store, {
            vehicleDraft: value,
            onboardingError: null,
            currentStepIndex: 3,
          });
          developmentLog('driver-onboarding', 'vehicle.saved-locally', { target: 3 });
        },

        loadOnboardingCatalogs(): void {
          loadVehicleTypeOptions();
        },

        goToStep(index: number): void {
          if (store.onboardingBusy()) {
            developmentLog('driver-onboarding', 'step.blocked-busy', { requested: index }, true);
            return;
          }
          const maxAllowed = store.canFinishOnboarding()
            ? 3
            : store.canGoToVehicle()
              ? 2
              : store.canGoToDriverProfile()
                ? 1
                : 0;

          const target = Math.min(Math.max(index, 0), maxAllowed);
          developmentLog('driver-onboarding', 'step.requested', { from: store.currentStepIndex(), requested: index, target }, target !== index);
          patchState(store, { currentStepIndex: target });
        },

        goPreviousStep(): void {
          if (store.onboardingBusy()) return;
          patchState(store, {
            currentStepIndex: Math.max(
              0,
              store.currentStepIndex() - 1,
            ),
          });
        },

        /** Reset a new wizard visit without discarding a request already in progress. */
        resetOnboarding(): void {
          if (store.onboardingBusy()) return;
          patchState(store, {
            currentStepIndex: 0,
            userDraft: null,
            createdUser: null,
            recoveryCandidate: null,
            recoveringUser: false,
            recoveryError: null,
            driverProfileDraft: null,
            vehicleDraft: null,
            savingUser: false,
            savingOnboarding: false,
            onboardingError: null,
            createdDriverProfile: null,
          });
        },
      };
    },
  ),
);

function getErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    const backendMessage = typeof body === 'object' && body !== null && 'message' in body
      ? body.message : undefined;

    if (typeof backendMessage === 'string') {
      return backendMessage;
    }

    if (Array.isArray(backendMessage)) {
      return backendMessage.filter((message): message is string => typeof message === 'string').join(' ');
    }

    return error.message || 'Ha ocurrido un error de red.';
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Ha ocurrido un error inesperado.';
}

/** Show safe, actionable recovery errors without logging requests or personal data. */
function getRecoveryError(error: unknown): string {
  const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
  if (status === 404) return 'No se encontró un usuario conductor activo con ese teléfono.';
  if (status === 409) return 'El usuario ya tiene un perfil, incluso si está archivado.';
  return getErrorMessage(error);
}

/** Do not log request/response bodies, URLs, error messages or identifiers. */
function traceRequestError(event: string, error: unknown): void {
  const status = typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number' ? error.status : null;
  developmentLog('driver-onboarding', event, { status }, true);
}
