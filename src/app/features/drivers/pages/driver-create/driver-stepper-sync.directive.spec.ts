import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DriverStepperSyncDirective } from './driver-stepper-sync.directive';

/** Exercise the real Material linear stepper, not just a mocked index. */
@Component({
  standalone: true,
  imports: [MatStepperModule, DriverStepperSyncDirective],
  template: `
    <mat-stepper [linear]="true" [appDriverStepIndex]="target()" (selectedIndexChange)="onSelection($event)">
      <mat-step [completed]="account()">Account</mat-step>
      <mat-step [completed]="profile()">Profile</mat-step>
      <mat-step [completed]="vehicle()">Vehicle</mat-step>
      <mat-step>Confirmation</mat-step>
    </mat-stepper>
  `,
})
class StepperHost {
  readonly target = signal(0);
  readonly account = signal(false);
  readonly profile = signal(false);
  readonly vehicle = signal(false);
  readonly blockSelection = signal(false);
  readonly stepper = viewChild.required(MatStepper);

  onSelection(index: number): void {
    if (!this.blockSelection()) this.target.set(index);
  }
}

describe('DriverStepperSyncDirective', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [StepperHost],
    providers: [provideNoopAnimations()],
  }));

  it('advances when completion and target change in the same render', async () => {
    const fixture = TestBed.createComponent(StepperHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.componentInstance;
    host.account.set(true);
    host.target.set(1);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.stepper().selectedIndex).toBe(1);
    host.profile.set(true);
    host.target.set(2);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.stepper().selectedIndex).toBe(2);
    host.vehicle.set(true);
    host.target.set(3);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.stepper().selectedIndex).toBe(3);
  });

  it('keeps linear validation and restores a header selection rejected by the store', async () => {
    const fixture = TestBed.createComponent(StepperHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.componentInstance;
    host.stepper().selectedIndex = 2;
    expect(host.stepper().selectedIndex).toBe(0);
    host.account.set(true);
    host.target.set(1);
    fixture.detectChanges();
    await fixture.whenStable();
    host.blockSelection.set(true);
    host.stepper().selectedIndex = 0;
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.target()).toBe(1);
    expect(host.stepper().selectedIndex).toBe(1);
  });
});
