import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TuiStringHandler } from '@taiga-ui/cdk';
import { TuiButton, TuiDialogContext, TuiIcon, TuiLabel } from '@taiga-ui/core';
import { TuiLoader } from '@taiga-ui/core/components/loader';
import { TuiTextfield } from '@taiga-ui/core/components/textfield';
import { TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';
import { AlertService } from '../../../services/alert-service/alert.service';
import { SqlGenerationService } from '../../../services/sql-generation/sql-generation.service';
import type { SqlGenerationDialogData } from '../../../shared/services/dialog-sql-generation.service';
import { SQL_DIALECT_OPTIONS, type SqlDialectOption } from '../../../shared/model/sql-generation/sql-dialect.model';

@Component({
   selector: 'app-sql-generation-dialog',
   imports: [
      FormsModule,
      TuiButton,
      TuiIcon,
      TuiLabel,
      TuiLoader,
      TuiTextfield,
      TuiChevron,
      TuiDataListWrapper,
      TuiSelect,
   ],
   templateUrl: './sql-generation-dialog.component.html',
   styleUrl: './sql-generation-dialog.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class SqlGenerationDialogComponent implements OnInit {
   private readonly alertService = inject(AlertService);
   private readonly sqlGenerationService = inject(SqlGenerationService);
   private readonly destroyRef = inject(DestroyRef);
   private requestIndex = 0;

   readonly context = injectContext<TuiDialogContext<void, SqlGenerationDialogData>>();

   protected readonly dialectOptions = SQL_DIALECT_OPTIONS;
   protected readonly sql = signal('');
   protected readonly error = signal<string | null>(null);
   protected readonly loading = signal(false);
   protected selectedDialect = SQL_DIALECT_OPTIONS[0];
   protected readonly stringifyDialect: TuiStringHandler<SqlDialectOption> = dialect => dialect?.label ?? '';

   public ngOnInit(): void {
      this.loadSql(this.selectedDialect);
   }

   protected copyScript() {
      const script = this.sql();

      if (!script || this.loading() || this.error()) {
         return;
      }

      navigator.clipboard.writeText(script).then(() => {
         this.alertService.showMessage('SQL-скрипт скопирован');
      });
   }

   protected onDialectChange(dialect: SqlDialectOption | null) {
      if (!dialect || dialect.value === this.selectedDialect.value) {
         return;
      }

      this.selectedDialect = dialect;
      this.loadSql(dialect);
   }

   protected closeDialog() {
      this.context.completeWith();
   }

   private loadSql(dialect: SqlDialectOption) {
      const currentRequest = ++this.requestIndex;

      this.loading.set(true);
      this.error.set(null);
      this.sql.set('');

      this.sqlGenerationService.generateSql(this.context.data.schemeId, dialect.value)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(result => {
            if (currentRequest !== this.requestIndex) {
               return;
            }

            this.loading.set(false);

            if (result.status === 'ok' && result.data) {
               this.sql.set(result.data.sql);
               return;
            }

            this.error.set(result.error ?? 'Не удалось сгенерировать SQL');
         });
   }
}
