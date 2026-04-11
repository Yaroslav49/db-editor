import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TuiButton } from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';
import { AlertService } from '../../services/alert-service/alert.service';
import { TableService } from '../../services/tables/table.service';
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
   private readonly alertService = inject(AlertService);

   protected readonly tables = this.tableService.tables;
   protected readonly activeTab = signal<SchemePageTab>('tables');
   protected readonly schemeId = signal<number | null>(null);
   protected readonly tabItems = ['Таблицы', 'Отношения'];
   protected readonly relationItems: NavigableListItem[] = [
      { id: 'relation-1', name: 'Пользователи -> Роли' },
      { id: 'relation-2', name: 'Заказы -> Клиенты' },
      { id: 'relation-3', name: 'Товары -> Категории' }
   ];

   protected readonly tableItems = computed<NavigableListItem[]>(() =>
      this.tables().map(table => ({
         id: table.id,
         name: table.name
      }))
   );

   public ngOnInit(): void {
      this.activatedRoute.params
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(params => {
            const schemeId = Number(params['id']);

            if (Number.isNaN(schemeId)) {
               this.alertService.showError('Не удалось определить идентификатор схемы');
               return;
            }

            this.schemeId.set(schemeId);
            this.tableService.updateSchemeTables(schemeId);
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

   protected generateSql() {}

   protected openTable(table: NavigableListItem) {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.alertService.showError('Не удалось определить схему');
         return;
      }

      this.router.navigate(['/schemes/edit', schemeId, 'table', table.id]);
   }
}
