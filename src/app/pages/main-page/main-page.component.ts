import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { RouterOutlet } from '@angular/router';
import { TuiScrollbar } from '@taiga-ui/core';
import { distinctUntilChanged, map } from 'rxjs';
import { AlertService } from '../../services/alert-service/alert.service';
import { DatabaseSchemaService } from '../../services/database-schema/database-schema.service';
import { DataTypeService } from '../../services/data-types/data-type.service';
import { DatabaseSchemaComponent } from './database-schema/database-schema.component';

@Component({
   selector: 'app-main-page',
   imports: [RouterOutlet, TuiScrollbar, DatabaseSchemaComponent],
   templateUrl: './main-page.component.html',
   styleUrl: './main-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class MainPageComponent implements OnInit {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly destroyRef = inject(DestroyRef);
   private readonly alertService = inject(AlertService);
   private readonly databaseSchemaService = inject(DatabaseSchemaService);
   private readonly dataTypeService = inject(DataTypeService);

   public ngOnInit(): void {
      this.activatedRoute.params
         .pipe(
            map(params => Number(params['id'])),
            distinctUntilChanged(),
            takeUntilDestroyed(this.destroyRef)
         )
         .subscribe(schemeId => {
            if (Number.isNaN(schemeId)) {
               this.alertService.showError('Не удалось определить схему');
               this.databaseSchemaService.setSchema(null);
               return;
            }

            this.dataTypeService.updateDataTypes();
            this.databaseSchemaService.loadSchema(schemeId).subscribe(response => {
               if (response.status === 'ok') {
                  return;
               }

               this.alertService.showError('Не удалось загрузить схему базы данных');
            });
         });
   }
}
