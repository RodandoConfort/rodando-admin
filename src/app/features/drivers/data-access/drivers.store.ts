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
import { normalizeCubanPhone, profileFormIssue } from '../config/driver-profile-form.utils';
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

      const loadVehicleTypeOptions = rxMethod<void>(
        pipe(
          tap(() => {
            patchState(store, {
              catalogsLoading: true,
              catalogsError: null,
            });
          }),
          exhaustMap(() =>
            driversHttp.getVehicleTypeOptions().pipe(
              tapResponse({
                next: (items) => {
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
            if (store.onboardingBusy()) return EMPTY;
            const phone = normalizeCubanPhone(value['phoneNumber']);
            if (!phone) {
              patchState(store, { onboardingError: 'Introduce un teléfono válido.' });
              return EMPTY;
            }
            patchState(store, {
              savingUser: true,
              onboardingError: null,
              recoveryCandidate: null,
              recoveryError: null,
            });
            const createdUser = store.createdUser();
            const request = createdUser
              ? usersHttp.updateUser(createdUser.id, mapDriverUserFormToUpdatePayload(value))
              : usersHttp.createUser(mapDriverUserFormToCreatePayload(value));
            return request.pipe(
              tapResponse({
                next: (user) => {
                  patchState(store, {
                    userDraft: accountDraft(user),
                    createdUser: user,
                    currentStepIndex: 1,
                  });
                },
                error: (error: unknown) => patchState(store, { onboardingError: getErrorMessage(error) }),
                finalize: () => patchState(store, { savingUser: false }),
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
            return driversHttp.lookupOnboardingUser(phone).pipe(
              tapResponse({
                next: (user) => patchState(store, { recoveryCandidate: user }),
                error: (error: unknown) => patchState(store, { recoveryError: getRecoveryError(error) }),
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
            if (store.onboardingBusy() || store.createdDriverProfile()) return EMPTY;
            const user = store.createdUser();
            const profileDraft = store.driverProfileDraft();
            const vehicleDraft = store.vehicleDraft();

            if (!user || !profileDraft || !vehicleDraft) {
              patchState(store, { onboardingError: 'Completa todos los pasos antes de confirmar el onboarding.' });
              return EMPTY;
            }

            const issue = profileFormIssue(profileDraft);
            if (issue) {
              patchState(store, { onboardingError: DRIVER_PROFILE_FORM_ERRORS[issue] });
              return EMPTY;
            }

            patchState(store, { savingOnboarding: true, onboardingError: null });
            const payload = mapDriverProfileStepToPayload(user.id, profileDraft, vehicleDraft);
            return driversHttp.createDriverProfile(payload).pipe(
              tapResponse({
                next: (createdProfile) => {
                  patchState(store, {
                    createdDriverProfile: createdProfile,
                    selected: createdProfile,
                    items: [createdProfile, ...store.items().filter((item) => item.id !== createdProfile.id)],
                  });
                },
                error: (error: unknown) => patchState(store, { onboardingError: getErrorMessage(error) }),
                finalize: () => patchState(store, { savingOnboarding: false }),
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
          if (store.onboardingBusy() || !store.createdUser()) return;
          const issue = profileFormIssue(value);
          if (issue) {
            patchState(store, { onboardingError: DRIVER_PROFILE_FORM_ERRORS[issue] });
            return;
          }
          patchState(store, {
            driverProfileDraft: value,
            onboardingError: null,
            currentStepIndex: 2,
          });
        },

        /** Retain vehicle draft only after the account and profile steps are complete. */
        submitVehicleStep(value: DynamicFormValue): void {
          if (store.onboardingBusy() || !store.canGoToVehicle()) return;
          patchState(store, {
            vehicleDraft: value,
            onboardingError: null,
            currentStepIndex: 3,
          });
        },

        loadOnboardingCatalogs(): void {
          loadVehicleTypeOptions();
        },

        goToStep(index: number): void {
          if (store.onboardingBusy()) return;
          const maxAllowed = store.canFinishOnboarding()
            ? 3
            : store.canGoToVehicle()
              ? 2
              : store.canGoToDriverProfile()
                ? 1
                : 0;

          patchState(store, {
            currentStepIndex: Math.min(
              Math.max(index, 0),
              maxAllowed,
            ),
          });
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
