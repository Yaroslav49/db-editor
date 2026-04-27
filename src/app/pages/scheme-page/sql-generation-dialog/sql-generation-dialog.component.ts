import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TuiButton, TuiDialogContext, TuiIcon } from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';
import { AlertService } from '../../../services/alert-service/alert.service';

@Component({
   selector: 'app-sql-generation-dialog',
   imports: [TuiButton, TuiIcon],
   templateUrl: './sql-generation-dialog.component.html',
   styleUrl: './sql-generation-dialog.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class SqlGenerationDialogComponent {
   private readonly alertService = inject(AlertService);

   readonly context = injectContext<TuiDialogContext<void, string>>();

   protected copyScript() {
      navigator.clipboard.writeText(this.context.data).then(() => {
         this.alertService.showMessage('SQL-скрипт скопирован');
      });
   }

   protected closeDialog() {
      this.context.completeWith();
   }
}
