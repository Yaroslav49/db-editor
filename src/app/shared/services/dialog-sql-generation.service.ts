import { Injectable } from '@angular/core';
import { tuiDialog } from '@taiga-ui/core';
import { SqlGenerationDialogComponent } from '../../pages/scheme-page/sql-generation-dialog/sql-generation-dialog.component';

@Injectable({ providedIn: 'root' })
export class DialogSqlGenerationService {
   private readonly sqlDialog = tuiDialog(SqlGenerationDialogComponent, {
      dismissible: true,
      size: 'l',
   });

   public showSqlDialog(script: string): void {
      this.sqlDialog(script).subscribe();
   }
}
