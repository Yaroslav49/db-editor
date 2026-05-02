import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
   selector: 'app-database-schema',
   templateUrl: './database-schema.component.html',
   styleUrl: './database-schema.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class DatabaseSchemaComponent {}
