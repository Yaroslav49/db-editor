import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TuiButton } from '@taiga-ui/core';

@Component({
   selector: 'app-welcome-page',
   imports: [TuiButton],
   templateUrl: './welcome-page.component.html',
   styleUrl: './welcome-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class WelcomePageComponent {

}
