import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { DynamicFieldConfig } from '../../form.types';
import { calendarDate, wallMinuteAt, wallMinuteToIso } from './datetime.utils';

/** Read-only date input with calendar and clock selectors; writes only ISO instants or null. */
@Component({
  selector: 'app-datetime-field',
  standalone: true,
  imports: [MatDatepickerModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatIconModule],
  templateUrl: './datetime-field.html',
  styleUrl: './datetime-field.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatetimeField {
  readonly field = input.required<DynamicFieldConfig>();
  readonly control = input.required<FormControl>();
  readonly zone = computed(() => this.field().timeZone ?? 'UTC');
  readonly date = signal<Date | null>(null);
  readonly hour = signal(0);
  readonly minute = signal(0);
  readonly error = signal<string | null>(null);
  readonly controlDisabled = signal(false);
  readonly locked = computed(() => !!this.field().disabled || !!this.field().readonly || this.controlDisabled());
  readonly hours = Array.from({ length: 24 }, (_, i) => i);
  readonly minutes = Array.from({ length: 60 }, (_, i) => i);

  private readonly synchronize = effect(onCleanup => {
    const control = this.control();
    const zone = this.zone();
    const sync = () => {
      this.controlDisabled.set(control.disabled);
      const value: unknown = control.value;
      if (value === null || value === undefined || value === '') {
        this.date.set(null);
        this.hour.set(0);
        this.minute.set(0);
        this.error.set(null);
        return;
      }
      try {
        if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Error();
        const wall = wallMinuteAt(value, zone);
        this.date.set(calendarDate(wall));
        this.hour.set(wall.hour);
        this.minute.set(wall.minute);
        this.error.set(null);
      } catch {
        this.error.set('Fecha registrada no válida. Selecciona una fecha nueva.');
      }
    };
    sync();
    const subscription = control.valueChanges.subscribe(sync);
    const status = control.statusChanges.subscribe(() => this.controlDisabled.set(control.disabled));
    onCleanup(() => { subscription.unsubscribe(); status.unsubscribe(); });
  });

  twoDigits(value: number): string { return String(value).padStart(2, '0'); }

  selectDate(date: Date | null): void {
    if (this.locked()) return;
    if (!date) { this.clear(); return; }
    this.date.set(date);
    this.commit();
  }
  selectHour(hour: number): void {
    if (this.locked() || !this.date()) return;
    this.hour.set(hour);
    this.commit();
  }
  selectMinute(minute: number): void {
    if (this.locked() || !this.date()) return;
    this.minute.set(minute);
    this.commit();
  }

  /** Explicitly clear optional dates; the backend receives null as before. */
  clear(): void {
    if (this.locked() || !this.field().clearable) return;
    this.control().setValue(null);
    this.control().markAsTouched();
    this.control().markAsDirty();
  }

  private commit(): void {
    const day = this.date();
    if (!day) return;
    const control = this.control();
    try {
      const previous: unknown = control.value;
      const iso = wallMinuteToIso({
        year: day.getFullYear(), month: day.getMonth() + 1, day: day.getDate(),
        hour: this.hour(), minute: this.minute(),
      }, this.zone(), typeof previous === 'string' ? previous : null);
      this.error.set(null);
      control.setValue(iso);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Fecha u hora no válida.');
      control.setErrors({ ...control.errors, invalidWallTime: true });
    }
    control.markAsTouched();
    control.markAsDirty();
  }
}
