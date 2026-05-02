import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TuiScrollbar } from '@taiga-ui/core';
import { DatabaseSchemaComponent } from './database-schema/database-schema.component';

@Component({
   selector: 'app-main-page',
   imports: [RouterOutlet, TuiScrollbar, DatabaseSchemaComponent],
   templateUrl: './main-page.component.html',
   styleUrl: './main-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class MainPageComponent {}
