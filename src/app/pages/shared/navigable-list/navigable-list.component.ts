import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';

export interface NavigableListItem {
   id: number | string;
   name: string;
}

@Component({
   selector: 'app-navigable-list',
   imports: [TuiIcon],
   templateUrl: './navigable-list.component.html',
   styleUrl: './navigable-list.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class NavigableListComponent {
   public items = input.required<ReadonlyArray<NavigableListItem>>();
   public emptyText = input('Список пока пуст');
   public itemSelected = output<NavigableListItem>();

   protected selectItem(item: NavigableListItem) {
      this.itemSelected.emit(item);
   }
}
