import { ChangeDetectionStrategy, Component, inject, OnInit, QueryList, ViewChildren } from '@angular/core';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { AlertService } from '../../services/alert-service/alert.service';
import { SchemeService } from '../../services/schemes/scheme.service';
import { SchemeCardComponent } from './scheme-card/scheme-card.component';

@Component({
   selector: 'app-schemes-page',
   imports: [SchemeCardComponent, TuiButton],
   templateUrl: './schemes-page.component.html',
   styleUrl: './schemes-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class SchemesPageComponent implements OnInit {
   private readonly schemeService = inject(SchemeService);
   private readonly alertService = inject(AlertService);

   protected schemes = this.schemeService.schemes;

   @ViewChildren(SchemeCardComponent)
   protected schemeElements!: QueryList<SchemeCardComponent>;

   public ngOnInit(): void {
      this.schemeService.updateUserSchemes();
   }

   protected createScheme() {
      this.schemeService.createScheme().subscribe(result => {
         if (result.status === 'ok' && result.data) {
            setTimeout(() => {
               const element = this.schemeElements.find(
                  schemeElement => schemeElement.scheme().id === result.data?.id
               );

               element?.startEdit();
            }, 100);

            return;
         }

         this.alertService.showError(result.error || 'Не удалось создать схему');
      });
   }
}
