import { afterRenderEffect, Directive, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatStepper } from '@angular/material/stepper';
import { developmentLog } from '../../../../core/diagnostics/development-log';

/**
 * Apply the store's requested index after MatStep completion inputs have rendered.
 * A linear stepper can silently reject a parent selectedIndex binding evaluated
 * before the completed inputs of its children. Keep the store authoritative and
 * recheck when a header selection is accepted or rejected by the store.
 */
@Directive({ selector: 'mat-stepper[appDriverStepIndex]', standalone: true })
export class DriverStepperSyncDirective {
  readonly appDriverStepIndex = input.required<number>();
  private readonly stepper = inject(MatStepper);
  private readonly selectionRevision = signal(0);

  constructor() {
    this.stepper.selectedIndexChange.pipe(takeUntilDestroyed()).subscribe(() => {
      this.selectionRevision.update((revision) => revision + 1);
    });

    afterRenderEffect(() => {
      const target = this.appDriverStepIndex();
      this.selectionRevision();
      untracked(() => {
        if (this.stepper.steps.length <= target || target < 0 || this.stepper.selectedIndex === target) return;
        const from = this.stepper.selectedIndex;
        this.stepper.selectedIndex = target;
        const actual = this.stepper.selectedIndex;
        developmentLog('driver-onboarding', actual === target ? 'step.rendered' : 'step.render-blocked', {
          from, target, actual,
          incompleteSteps: this.stepper.steps.toArray().slice(0, target)
            .map((step, index) => step.completed ? null : String(index))
            .filter((index): index is string => index !== null),
        }, actual !== target);
      });
    });
  }
}
