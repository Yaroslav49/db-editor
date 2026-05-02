import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TuiButton } from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';
import { AlertService } from '../../services/alert-service/alert.service';
import { RelationshipService } from '../../services/relationships/relationship.service';
import { TableService } from '../../services/tables/table.service';
import { DialogSqlGenerationService } from '../../shared/services/dialog-sql-generation.service';
import { NavigableListComponent, NavigableListItem } from '../shared/navigable-list/navigable-list.component';

type SchemePageTab = 'tables' | 'relations';

@Component({
   selector: 'app-scheme-page',
   imports: [TuiButton, TuiSegmented, NavigableListComponent],
   templateUrl: './scheme-page.component.html',
   styleUrl: './scheme-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class SchemePageComponent implements OnInit {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly destroyRef = inject(DestroyRef);
   private readonly tableService = inject(TableService);
   private readonly relationshipService = inject(RelationshipService);
   private readonly alertService = inject(AlertService);
   private readonly dialogSqlGenerationService = inject(DialogSqlGenerationService);

   protected readonly tables = this.tableService.tables;
   protected readonly relationships = this.relationshipService.relationships;
   protected readonly activeTab = signal<SchemePageTab>('tables');
   protected readonly schemeId = signal<number | null>(null);
   protected readonly tabItems = ['Таблицы', 'Отношения'];

   protected readonly tableItems = computed<NavigableListItem[]>(() =>
      this.tables().map(table => ({
         id: table.id,
         name: table.name
      }))
   );

   protected readonly relationItems = computed<NavigableListItem[]>(() =>
      this.relationships().map(relationship => ({
         id: relationship.id,
         name: relationship.name
      }))
   );

   public ngOnInit(): void {
      const schemeRoute = this.activatedRoute.parent ?? this.activatedRoute;

      schemeRoute.params
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(params => {
            const schemeId = Number(params['id']);

            if (Number.isNaN(schemeId)) {
               this.alertService.showError('Не удалось определить идентификатор схемы');
               return;
            }

            this.schemeId.set(schemeId);
            this.tableService.updateSchemeTables(schemeId);
            this.relationshipService.updateSchemeRelationships(schemeId);
         });
   }

   protected get activeTabIndex(): number {
      return this.activeTab() === 'tables' ? 0 : 1;
   }

   protected set activeTabIndex(index: number) {
      this.activeTab.set(index === 0 ? 'tables' : 'relations');
   }

   protected createTable() {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.alertService.showError('Не удалось определить схему для создания таблицы');
         return;
      }

      this.tableService.createTable(schemeId).subscribe(result => {
         if (result.status === 'ok') {
            return;
         }

         this.alertService.showError('Не удалось создать таблицу');
      });
   }

   protected createRelationship() {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.alertService.showError('Не удалось определить схему для создания отношения');
         return;
      }

      this.router.navigate(['/schemes/edit', schemeId, 'relation']);
   }

   protected generateSql() {
      const sqlScript = `CREATE TABLE "Таблица 6" (
   "id" BIGSERIAL PRIMARY KEY,
   "Атрибут 1" VARCHAR(255) NOT NULL,
   "Атрибут 2" INTEGER
);

CREATE TABLE "Таблица 7" (
   "id" BIGSERIAL PRIMARY KEY,
   "Атрибут 1" VARCHAR(255) NOT NULL,
   "Атрибут 2" INTEGER,
   "table_1_id" BIGINT REFERENCES "Таблица 5" ("id")
);`;

      this.dialogSqlGenerationService.showSqlDialog(sqlScript);
   }

   protected openTable(table: NavigableListItem) {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.alertService.showError('Не удалось определить схему');
         return;
      }

      this.router.navigate(['/schemes/edit', schemeId, 'table', table.id]);
   }

   protected openRelation(relation: NavigableListItem) {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.alertService.showError('Не удалось определить схему');
         return;
      }

      this.router.navigate(['/schemes/edit', schemeId, 'relation', relation.id]);
   }
}
