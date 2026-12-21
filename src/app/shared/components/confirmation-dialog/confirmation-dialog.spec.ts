import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { Component } from '@angular/core';
import { ConfirmationDialog, ConfirmationDialogData } from './confirmation-dialog';

@Component({ template: '' })
class DialogHost {}

describe('ConfirmationDialog', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DialogHost],
      providers: [provideNoopAnimations()],
    });
  });

  for (const [label, expected] of [
    ['Volver', false],
    ['Cancelar viaje', true],
  ] as const) {
    it(`returns ${expected} for the "${label}" button`, async () => {
      const fixture = TestBed.createComponent(DialogHost);
      fixture.detectChanges();
      const dialog = TestBed.inject(MatDialog);
      const ref = dialog.open<ConfirmationDialog, ConfirmationDialogData, boolean>(
        ConfirmationDialog,
        {
          data: {
            title: 'Cancelar viaje',
            message: 'Esta acción no se puede deshacer.',
            confirmLabel: 'Cancelar viaje',
          },
        },
      );
      const result = jasmine.createSpy('result');
      ref.afterClosed().subscribe(result);
      const loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
      const modal = await loader.getHarness(MatDialogHarness);
      expect(await modal.getTitleText()).toBe('Cancelar viaje');
      expect(await modal.getContentText()).toContain('Esta acción no se puede deshacer.');
      await (await modal.getHarness(MatButtonHarness.with({ text: label }))).click();
      expect(result).toHaveBeenCalledOnceWith(expected);
    });
  }
});
