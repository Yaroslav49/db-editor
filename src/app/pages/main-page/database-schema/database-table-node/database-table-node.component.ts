import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export interface DatabaseTableAttribute {
   name: string;
   type: string;
}

export interface DatabaseTableNodeData {
   name: string;
   attributes: DatabaseTableAttribute[];
}

@Component({
   selector: 'app-database-table-node',
   templateUrl: './database-table-node.component.html',
   styleUrl: './database-table-node.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class DatabaseTableNodeComponent {
   @Input({ required: true })
   table!: DatabaseTableNodeData;
}
