import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatStepperModule } from '@angular/material/stepper';

import { DynamicForm } from '../../../../shared/form/dynamic-form/dynamic-form';
import { EntityPageCard } from '../../../../shared/components/entity-page-card/entity-page-card';
import { DynamicFormValue } from '../../../../shared/form/dynamic-form-builder';
import { EntityPageCardAction } from '../../../../shared/components/entity-page-card/entity-page-card.types';

import { CREATE_USER_FORM_CONFIG } from '../../../users/config/users-form.config';
import {
  CREATE_DRIVER_PROFILE_FORM_CONFIG,
  RECOVER_DRIVER_USER_FORM_CONFIG,
  buildDriverVehicleFormConfig,
} from '../../config/driver-onboarding-form.config';
import { DriversStore } from '../../data-access/drivers.store';
import { calendarDay } from '../../config/driver-profile-form.utils';
import { DriverStepperSyncDirective } from './driver-stepper-sync.directive';
import { developmentLog } from '../../../../core/diagnostics/development-log';
import type { DynamicFormConfig } from '../../../../shared/form/form.types';

@Component({
  selector: 'app-driver-create-page',
  standalone: true,
  imports: [
    MatStepperModule,
    DriverStepperSyncDirective,
    MatButtonModule,
    MatIconModule,
    DynamicForm,
    EntityPageCard,
  ],
  templateUrl: './driver-create.page.html',
  styleUrl: './driver-create.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DriverCreatePage {
  readonly store = inject(DriversStore);

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly recoveryMode = signal(false);
  readonly editingUser = signal(false);
  readonly recoveryFormConfig = RECOVER_DRIVER_USER_FORM_CONFIG;

  /** The initial password is only shown for account creation; photo upload is disabled. */
  readonly userFormConfig = computed<DynamicFormConfig>(() => ({
    ...CREATE_USER_FORM_CONFIG,
    fields: CREATE_USER_FORM_CONFIG.fields
      .filter((field) => !this.store.createdUser() || field.key !== 'password')
      .map((field) => field.type === 'image'
        ? { ...field, disabled: true, hint: 'Carga de fotografías temporalmente deshabilitada.' }
        : field),
    submitLabel: this.store.createdUser() ? 'Guardar cambios' : 'Guardar y continuar',
    submitLoadingLabel: this.store.createdUser() ? 'Guardando usuario...' : 'Creando usuario...',
    submitIcon: 'arrow_forward',
    showCancel: false,
  }));

  /** Close the explicit edit mode whenever the wizard leaves the account step. */
  private readonly closeUserEditEffect = effect(() => {
    if (this.store.currentStepIndex() !== 0) this.editingUser.set(false);
  });

  readonly driverProfileFormConfig = {
    ...CREATE_DRIVER_PROFILE_FORM_CONFIG,
    submitLabel: 'Guardar y continuar',
    submitLoadingLabel: 'Guardando...',
    submitIcon: 'arrow_forward',
    showCancel: false,
  };

  readonly vehicleFormConfig = computed(() =>
    buildDriverVehicleFormConfig(this.store.vehicleTypeOptions()),
  );

  readonly cardActions = computed<readonly EntityPageCardAction[]>(() => [
    {
      key: 'back',
      label: 'Volver',
      icon: 'arrow_back',
      placement: 'header',
      variant: 'text',
      tone: 'neutral',
    },
  ]);

  readonly confirmationSections = computed(() => [
    {
      title: 'Usuario',
      items: [
        {
          label: 'Usuario creado',
          value: this.store.createdUser()?.id ? 'Sí' : 'No',
        },
        {
          label: 'Nombre',
          value: this.displayValue(this.store.userDraft(), 'name'),
        },
        {
          label: 'Teléfono',
          value: this.displayValue(this.store.userDraft(), 'phoneNumber'),
        },
      ],
    },
    {
      title: 'Perfil del conductor',
      items: [
        {
          label: 'Licencia',
          value: this.displayValue(
            this.store.driverProfileDraft(),
            'driverLicenseNumber',
          ),
        },
        {
          label: 'Expira',
          value: this.displayValue(
            this.store.driverProfileDraft(),
            'driverLicenseExpirationDate',
          ),
        },
        {
          label: 'Background check',
          value: this.displayValue(
            this.store.driverProfileDraft(),
            'backgroundCheckStatus',
          ),
        },
        {
          label: 'Estado del conductor',
          value: this.displayValue(
            this.store.driverProfileDraft(),
            'driverStatus',
          ),
        },
        {
          label: 'Aprobado',
          value: this.store.driverProfileDraft()?.['isApproved'] ? 'Sí' : 'No',
        },
      ],
    },
    {
      title: 'Vehículo',
      items: [
        {
          label: 'Marca',
          value: this.displayValue(this.store.vehicleDraft(), 'make'),
        },
        {
          label: 'Modelo',
          value: this.displayValue(this.store.vehicleDraft(), 'model'),
        },
        {
          label: 'Año',
          value: this.displayValue(this.store.vehicleDraft(), 'year'),
        },
        {
          label: 'Placa',
          value: this.displayValue(this.store.vehicleDraft(), 'plateNumber'),
        },
        {
          label: 'Color',
          value: this.displayValue(this.store.vehicleDraft(), 'color'),
        },
        {
          label: 'Capacidad',
          value: this.displayValue(this.store.vehicleDraft(), 'capacity'),
        },
      ],
    },
  ]);

  private readonly loadCatalogsEffect = effect(() => {
    this.store.loadVehicleTypeOptions();
  });

  private readonly navigateAfterFinishEffect = effect(() => {
    const createdProfile = this.store.createdDriverProfile();

    if (!createdProfile) {
      return;
    }

    this.router.navigate(['..', createdProfile.id], {
      relativeTo: this.route,
    });
  });

  constructor() {
    this.store.resetOnboarding();
  }

  /** Switch between new account creation and explicit recovery without retaining credentials. */
  toggleRecoveryMode(): void {
    if (this.store.onboardingBusy() || this.store.createdUser()) return;
    this.store.clearRecovery();
    this.recoveryMode.update((value) => !value);
  }

  onCardAction(actionKey: string): void {
    if (actionKey === 'back') {
      this.goBack();
    }
  }

  /** Header navigation is checked by the store; rendered selection follows afterwards. */
  onStepChange(index: number): void {
    const previous = this.store.currentStepIndex();
    if (index === previous) return;
    this.store.goToStep(index);
    developmentLog('driver-onboarding', 'step.header-selection', {
      requested: index,
      accepted: this.store.currentStepIndex(),
      previous,
    }, this.store.currentStepIndex() !== index);
  }

  /** Open account editing only on explicit request. */
  beginUserEdit(): void {
    if (!this.store.createdUser() || this.store.onboardingBusy()) return;
    this.editingUser.set(true);
  }

  cancelUserEdit(): void {
    if (this.store.onboardingBusy()) return;
    this.editingUser.set(false);
  }

  submitUserStep(value: DynamicFormValue): void {
    if (this.store.createdUser() && !this.editingUser()) return;
    this.store.submitUserStep(value);
  }

  submitDriverProfileStep(value: DynamicFormValue): void {
    this.store.submitDriverProfileStep(value);
  }

  submitVehicleStep(value: DynamicFormValue): void {
    this.store.submitVehicleStep(value);
  }

  finishOnboarding(): void {
    this.store.finishOnboarding();
  }

  goToStep(index: number): void {
    this.store.goToStep(index);
  }

  goPreviousStep(): void {
    this.store.goPreviousStep();
  }

  goBack(): void {
    if (this.store.onboardingBusy()) return;
    this.router.navigate(['..'], {
      relativeTo: this.route,
    });
  }

  private displayValue(
    source: DynamicFormValue | null,
    key: string,
  ): string {
    const value = source?.[key];

    if (value === null || value === undefined || value === '') {
      return '—';
    }

    if (value instanceof Date) return calendarDay(value) ?? '—';
    return String(value);
  }
}
