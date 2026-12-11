import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal, untracked } from '@angular/core';
import { tapResponse } from '@ngrx/operators';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { debounceTime, exhaustMap, pipe, switchMap, tap } from 'rxjs';

import { SystemSettingsHttp } from './system-settings.http';
import {
  CreateSystemSettingPayload,
  SystemSetting,
  SystemSettingGroup,
  SystemSettingsQuery,
  UpdateSystemSettingPayload,
} from './system-settings.models';
import { developmentLog } from '../../../../core/diagnostics/development-log';
import { PaginationMeta } from '../../../../core/api/pagination.model';

interface UpdateSettingCommand {
  key: string;
  payload: UpdateSystemSettingPayload;
}

interface SetSettingActiveCommand {
  key: string;
  active: boolean;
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

/** Feature-local signal state; latest reads win and writes are single-flight. */
@Injectable()
export class SystemSettingsStore {
  private readonly http = inject(SystemSettingsHttp);

  private readonly querySignal = signal<SystemSettingsQuery>({
    page: 1,
    limit: 10,
  });

  private readonly settingsSignal = signal<readonly SystemSetting[]>([]);
  private readonly paginationSignal = signal<PaginationMeta>(EMPTY_PAGINATION_META);

  private readonly listLoadingSignal = signal(false);
  private readonly listErrorSignal = signal<string | null>(null);

  readonly query = this.querySignal.asReadonly();
  readonly settings = this.settingsSignal.asReadonly();
  readonly pagination = this.paginationSignal.asReadonly();
  readonly listLoading = this.listLoadingSignal.asReadonly();
  readonly listError = this.listErrorSignal.asReadonly();

/** Cancel stale reads before setting the loading flag. */
  readonly loadSettings = rxMethod<SystemSettingsQuery>(
    pipe(
      switchMap((query) => {
        this.listLoadingSignal.set(true);
        this.listErrorSignal.set(null);
        developmentLog('system-settings', 'loadSettings.request');
        return this.http.getSettings(query).pipe(
          tapResponse({
            next: (response) => {
              developmentLog('system-settings', 'loadSettings.success');
              this.settingsSignal.set(response.items);
              this.paginationSignal.set(response.meta);
            },
            error: (error: unknown) => {
              this.traceFailure('loadSettings.failed', error);
              this.listErrorSignal.set(this.getErrorMessage(error));
            },
            finalize: () => {
              this.listLoadingSignal.set(false);
            },
          }),
        );
      }),
    ),
  );

  readonly searchSettings = rxMethod<string>(
    pipe(
      debounceTime(300),
      tap((term) => {
        const query = this.patchQuery({
          page: 1,
          search: term.trim() || undefined,
        });

        this.loadSettings(query);
      }),
    ),
  );

  enterSettingsList(): void {
    const query = untracked(() => this.querySignal());
    this.loadSettings(query);
  }

  reloadSettings(): void {
    const query = untracked(() => this.querySignal());
    this.loadSettings(query);
  }

  setGroupFilter(group: SystemSettingGroup | null): void {
    const query = this.patchQuery({
      page: 1,
      group,
    });

    this.loadSettings(query);
  }

  setActiveFilter(active: boolean | null): void {
    const query = this.patchQuery({
      page: 1,
      active,
    });

    this.loadSettings(query);
  }

  setPublicFilter(isPublic: boolean | null): void {
    const query = this.patchQuery({
      page: 1,
      isPublic,
    });

    this.loadSettings(query);
  }

  /** Translate table pagination to the server's one-based convention. */
  setPage(page: number, limit: number): void {
    const query = this.patchQuery({
      page,
      limit,
    });

    this.loadSettings(query);
  }

  private readonly selectedSettingSignal = signal<SystemSetting | null>(null);
  private readonly detailLoadingSignal = signal(false);
  private readonly detailErrorSignal = signal<string | null>(null);

  readonly selectedSetting = this.selectedSettingSignal.asReadonly();
  readonly detailLoading = this.detailLoadingSignal.asReadonly();
  readonly detailError = this.detailErrorSignal.asReadonly();

/** Cancel stale reads before setting the loading flag. */
  readonly loadSettingDetail = rxMethod<string>(
    pipe(
      switchMap((key) => {
        this.detailLoadingSignal.set(true);
        this.detailErrorSignal.set(null);
        this.selectedSettingSignal.set(null);
        developmentLog('system-settings', 'loadSettingDetail.request');
        return this.http.getSettingByKey(key).pipe(
          tapResponse({
            next: (setting) => {
              developmentLog('system-settings', 'loadSettingDetail.success');
              this.selectedSettingSignal.set(setting);
            },
            error: (error: unknown) => {
              this.traceFailure('loadSettingDetail.failed', error);
              this.detailErrorSignal.set(this.getErrorMessage(error));
            },
            finalize: () => {
              this.detailLoadingSignal.set(false);
            },
          }),
        );
      }),
    ),
  );

  clearSelectedSetting(): void {
    this.selectedSettingSignal.set(null);
    this.detailErrorSignal.set(null);
  }

  private readonly createSavingSignal = signal(false);
  private readonly createErrorSignal = signal<string | null>(null);
  private readonly createdSettingSignal = signal<SystemSetting | null>(null);

  readonly createSaving = this.createSavingSignal.asReadonly();
  readonly createError = this.createErrorSignal.asReadonly();
  readonly createdSetting = this.createdSettingSignal.asReadonly();

/** Accept one mutation at a time; ignored clicks do not change busy state. */
  readonly createSetting = rxMethod<CreateSystemSettingPayload>(
    pipe(
      exhaustMap((payload) => {
        this.createSavingSignal.set(true);
        this.createErrorSignal.set(null);
        this.createdSettingSignal.set(null);
        developmentLog('system-settings', 'createSetting.request');
        return this.http.createSetting(payload).pipe(
          tapResponse({
            next: (setting) => {
              developmentLog('system-settings', 'createSetting.success');
              this.createdSettingSignal.set(setting);
              this.reloadSettings();
            },
            error: (error: unknown) => {
              this.traceFailure('createSetting.failed', error);
              this.createErrorSignal.set(this.getErrorMessage(error));
            },
            finalize: () => {
              this.createSavingSignal.set(false);
            },
          }),
        );
      }),
    ),
  );

  clearCreateState(): void {
    this.createErrorSignal.set(null);
    this.createdSettingSignal.set(null);
  }

  private readonly updateSavingSignal = signal(false);
  private readonly updateErrorSignal = signal<string | null>(null);
  private readonly updatedSettingSignal = signal<SystemSetting | null>(null);

  readonly updateSaving = this.updateSavingSignal.asReadonly();
  readonly updateError = this.updateErrorSignal.asReadonly();
  readonly updatedSetting = this.updatedSettingSignal.asReadonly();

/** Accept one mutation at a time; ignored clicks do not change busy state. */
  readonly updateSetting = rxMethod<UpdateSettingCommand>(
    pipe(
      exhaustMap(({ key, payload }) => {
        this.updateSavingSignal.set(true);
        this.updateErrorSignal.set(null);
        this.updatedSettingSignal.set(null);
        developmentLog('system-settings', 'updateSetting.request');
        return this.http.updateSetting(key, payload).pipe(
          tapResponse({
            next: (setting) => {
              developmentLog('system-settings', 'updateSetting.success');
              this.updatedSettingSignal.set(setting);
              this.selectedSettingSignal.set(setting);
              this.reloadSettings();
            },
            error: (error: unknown) => {
              this.traceFailure('updateSetting.failed', error);
              this.updateErrorSignal.set(this.getErrorMessage(error));
            },
            finalize: () => {
              this.updateSavingSignal.set(false);
            },
          }),
        );
      }),
    ),
  );

  clearUpdateState(): void {
    this.updateErrorSignal.set(null);
    this.updatedSettingSignal.set(null);
  }

  private readonly activeSavingKeySignal = signal<string | null>(null);
  private readonly activeErrorSignal = signal<string | null>(null);

  readonly activeSavingKey = this.activeSavingKeySignal.asReadonly();
  readonly activeError = this.activeErrorSignal.asReadonly();

/** Accept one mutation at a time; ignored clicks do not change busy state. */
  readonly setSettingActive = rxMethod<SetSettingActiveCommand>(
    pipe(
      exhaustMap(({ key, active }) => {
        this.activeSavingKeySignal.set(key);
        this.activeErrorSignal.set(null);
        developmentLog('system-settings', 'setSettingActive.request');
        return this.http.setSettingActive(key, active).pipe(
          tapResponse({
            next: (setting) => {
              developmentLog('system-settings', 'setSettingActive.success');
              this.settingsSignal.update((items) =>
                items.map((item) => (item.key === setting.key ? setting : item)),
              );

              const selected = this.selectedSettingSignal();

              if (selected?.key === setting.key) {
                this.selectedSettingSignal.set(setting);
              }
              // Requery rather than leave an inactive row in an active-only list.
              this.reloadSettings();
            },
            error: (error: unknown) => {
              this.traceFailure('setSettingActive.failed', error);
              this.activeErrorSignal.set(this.getErrorMessage(error));
            },
            finalize: () => {
              this.activeSavingKeySignal.set(null);
            },
          }),
        );
      }),
    ),
  );

  private patchQuery(patch: Partial<SystemSettingsQuery>): SystemSettingsQuery {
    const query: SystemSettingsQuery = {
      ...this.querySignal(),
      ...patch,
    };

    this.querySignal.set(query);

    return query;
  }

  /** Log only HTTP status; configuration values and backend payloads are never logged. */
  private traceFailure(event: string, error: unknown): void {
    developmentLog('system-settings', event, { status: error instanceof HttpErrorResponse ? error.status : null }, true);
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body: unknown = error.error;
      const backendMessage = typeof body === 'object' && body !== null && 'message' in body ? body.message : undefined;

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

  setLocalCreateError(message: string): void {
    this.createErrorSignal.set(message);
  }

  setLocalUpdateError(message: string): void {
    this.updateErrorSignal.set(message);
  }
}
