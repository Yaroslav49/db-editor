import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TuiButton } from '@taiga-ui/core';
import { DialogAuthorizationService } from '../../shared/services/dialog-authorization.service';

@Component({
   selector: 'app-welcome-page',
   imports: [TuiButton],
   templateUrl: './welcome-page.component.html',
   styleUrl: './welcome-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class WelcomePageComponent {
   protected dialogAuthService = inject(DialogAuthorizationService);
}
