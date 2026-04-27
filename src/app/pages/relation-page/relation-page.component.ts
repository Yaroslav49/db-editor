import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TuiStringHandler } from '@taiga-ui/cdk';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { TuiTextfield } from '@taiga-ui/core/components/textfield';
import { TuiChevron, TuiChip, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';

@Component({
   selector: 'app-relation-page',
   imports: [
      FormsModule,
      RouterLink,
      TuiButton,
      TuiIcon,
      TuiTextfield,
      TuiSelect,
      TuiChevron,
      TuiDataListWrapper,
      TuiChip,
   ],
   templateUrl: './relation-page.component.html',
   styleUrl: './relation-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class RelationPageComponent {
   private readonly activatedRoute = inject(ActivatedRoute);

   protected readonly schemeId = signal(Number(this.activatedRoute.snapshot.params['scheme-id']) || null);
   protected readonly relationName = signal(
      this.activatedRoute.snapshot.queryParamMap.get('name') || 'Отношение'
   );

   protected readonly tableOptions = ['Таблица 6', 'Таблица 7'];
   protected readonly relationTypeOptions = ['Один ко многим', 'Многие к одному', 'Один к одному'];
   protected readonly firstTableAttributes = ['id'];
   protected readonly secondTableAttributes = ['table_id'];

   protected firstTable = this.tableOptions[0];
   protected secondTable = this.tableOptions[1];
   protected relationType = this.relationTypeOptions[0];

   protected readonly stringify: TuiStringHandler<string> = item => item || '';
}
