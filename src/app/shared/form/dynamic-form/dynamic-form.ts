import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { merge, startWith } from 'rxjs';

import { SubmitButton } from '../../components/buttons/submit-button/submit-button';
import { DynamicField } from '../dynamic-field/dynamic-field';
import {
  DynamicFormBuilder,
  DynamicFormValue,
} from '../dynamic-form-builder';
import { getFormError } from '../form-errors';
import { developmentLog } from '../../../core/diagnostics/development-log';
import {
  DynamicFieldConfig,
  DynamicFormConfig,
} from '../form.types';

@Component({
  selector: 'app-dynamic-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    DynamicField,
    SubmitButton,
  ],
  templateUrl: './dynamic-form.html',
  styleUrl: './dynamic-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicForm {
  private readonly dynamicFormBuilder = inject(DynamicFormBuilder);

  readonly config = input.required<DynamicFormConfig>();
  readonly initialValue = input<DynamicFormValue | null>(null);
  readonly saving = input(false);
  readonly error = input<string | null>(null);
  /** Opt-in diagnostics and change-only submit; existing forms retain their defaults. */
  readonly debugScope = input<string | null>(null);
  readonly requireChanges = input(false);

  readonly submitted = output<DynamicFormValue>();
  readonly cancelled = output<void>();

  readonly form = signal<FormGroup>(new FormGroup({}));
  readonly formInvalid = signal(true);
  readonly formPending = signal(false);
  readonly formChanged = signal(false);
  readonly formValidationError = signal<string | null>(null);

  readonly submitDisabled = computed(() => {
    const disableWhenInvalid = this.config().disableSubmitWhenInvalid ?? false;

    return this.saving() || this.formPending() ||
      (this.requireChanges() && !this.formChanged()) ||
      (disableWhenInvalid && this.formInvalid());
  });

  readonly imageAsideFields = computed(() =>
    this.config().fields.filter((field) => field.type === 'image'),
  );

  readonly mainFields = computed(() =>
    this.config().fields.filter((field) => field.type !== 'image'),
  );

  readonly isImageAsideLayout = computed(
    () =>
      this.config().layout === 'image-aside' &&
      this.imageAsideFields().length > 0,
  );

  private readonly buildForm = effect((onCleanup) => {
    const form = this.dynamicFormBuilder.build(
      this.config(),
      this.initialValue() ?? {},
    );

    const baseline = form.getRawValue() as DynamicFormValue;
    const syncFormState = (): void => {
      this.formInvalid.set(form.invalid);
      this.formPending.set(form.pending);
      this.formChanged.set(Object.keys(baseline).some((key) => !Object.is(form.get(key)?.value, baseline[key])));
      this.formValidationError.set(getFormError(this.config(), form));
    };

    this.form.set(form);
    syncFormState();

    const subscription = merge(form.statusChanges, form.valueChanges)
      .pipe(startWith(null))
      .subscribe(() => {
        syncFormState();
      });

    onCleanup(() => {
      subscription.unsubscribe();
    });
  });

  readonly visibleGroups = computed(() => {
    const config = this.config();
    const groups = config.groups ?? [];

    return groups
      .map((group) => ({
        ...group,
        fields: config.fields.filter((field) => field.group === group.key),
      }))
      .filter((group) => group.fields.length > 0);
  });

  readonly ungroupedFields = computed(() =>
    this.config().fields.filter((field) => !field.group),
  );

  readonly hasGroups = computed(() => this.visibleGroups().length > 0);

  groupImageFields(
    fields: readonly DynamicFieldConfig[],
  ): readonly DynamicFieldConfig[] {
    return fields.filter((field) => field.type === 'image');
  }

  groupCheckboxFields(
    fields: readonly DynamicFieldConfig[],
  ): readonly DynamicFieldConfig[] {
    return fields.filter((field) => field.type === 'checkbox');
  }

  groupMainFields(
    fields: readonly DynamicFieldConfig[],
  ): readonly DynamicFieldConfig[] {
    return fields.filter(
      (field) => field.type !== 'image' && field.type !== 'checkbox',
    );
  }

  /** Reject invalid/busy submissions even when invoked by Enter or programmatically. */
  submit(): void {
    const form = this.form();
    const scope = this.debugScope();
    if (this.saving() || form.pending || (this.requireChanges() && !this.formChanged())) {
      if (scope) developmentLog(scope, 'submit.blocked', {
        saving: this.saving(), pending: form.pending, changed: this.formChanged(),
      }, true);
      return;
    }

    if (form.invalid) {
      form.markAllAsTouched();
      this.formInvalid.set(true);
      this.formValidationError.set(getFormError(this.config(), form));
      if (scope) developmentLog(scope, 'submit.invalid', {
        fields: Object.keys(form.controls).filter((key) => form.controls[key].invalid),
        formErrors: Object.keys(form.errors ?? {}),
      }, true);
      return;
    }

    if (scope) developmentLog(scope, 'submit.valid', { fieldCount: Object.keys(form.controls).length });
    this.submitted.emit(form.getRawValue());
  }
}
