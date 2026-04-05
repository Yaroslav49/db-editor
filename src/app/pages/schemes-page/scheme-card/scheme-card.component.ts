import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { AlertService } from '../../../services/alert-service/alert.service';
import { SchemeService } from '../../../services/schemes/scheme.service';
import { Scheme } from '../../../shared/model/schemes/scheme.model';

@Component({
   selector: 'app-scheme-card',
   imports: [TuiIcon, TuiButton, TuiAutoFocus, ReactiveFormsModule],
   templateUrl: './scheme-card.component.html',
   styleUrl: './scheme-card.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class SchemeCardComponent {
   private readonly schemeService = inject(SchemeService);
   private readonly alertService = inject(AlertService);
   private readonly router = inject(Router);

   public scheme = input.required<Scheme>();

   protected schemeName = new FormControl('', { nonNullable: true });
   protected isNameEdited = signal(false);

   public startEdit() {
      this.isNameEdited.set(true);
      this.schemeName.setValue(this.scheme().name);
   }

   protected openScheme() {
      if (this.isNameEdited()) {
         return;
      }

      this.router.navigate(['/schemes/edit', this.scheme().id]);
   }

   protected cancelEdit() {
      this.isNameEdited.set(false);
      this.schemeName.setValue(this.scheme().name);
   }

   protected editName() {
      const schemeId = this.scheme().id;
      const newSchemeName = this.schemeName.value.trim();

      if (newSchemeName === '') {
         this.cancelEdit();
         return;
      }

      this.schemeService.renameScheme(schemeId, newSchemeName).subscribe(result => {
         if (result.status === 'ok') {
            this.isNameEdited.set(false);
            return;
         }

         this.alertService.showError('Не удалось переименовать схему');
         this.cancelEdit();
      });
   }

   protected selectInputText(event: FocusEvent) {
      const input = event.target as HTMLInputElement;
      input?.select();
   }

   protected stopCardClick(event: Event) {
      event.stopPropagation();
   }

   protected confirmDeleteScheme() {
      this.alertService.confirmOperation(
         'Вы уверены, что хотите удалить схему? Это действие необратимо',
         this.deleteScheme.bind(this)
      );
   }

   private deleteScheme() {
      this.schemeService.deleteScheme(this.scheme().id).subscribe(result => {
         if (result.status === 'ok') {
            return;
         }

         this.alertService.showError('Не удалось удалить схему');
      });
   }
}
