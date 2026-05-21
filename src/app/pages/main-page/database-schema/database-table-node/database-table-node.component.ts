import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';

export interface DatabaseTableAttribute {
   name: string;
   type: string;
   isPk: boolean;
   size: number;
}

export interface DatabaseTableNodeData {
   name: string;
   attributes: DatabaseTableAttribute[];
}

@Component({
   selector: 'app-database-table-node',
   imports: [TuiIcon],
   templateUrl: './database-table-node.component.html',
   styleUrl: './database-table-node.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class DatabaseTableNodeComponent {
   @Input({ required: true })
   table!: DatabaseTableNodeData;

   protected getTypeLabel(attribute: DatabaseTableAttribute): string {
      return attribute.size > 0
         ? `${attribute.type}(${attribute.size})`
         : attribute.type;
   }
}
