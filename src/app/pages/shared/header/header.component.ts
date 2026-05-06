import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { AuthorizationService } from '../../../services/authorization/authorization.service';
import { DialogAuthorizationService } from '../../../shared/services/dialog-authorization.service';

@Component({
  selector: 'app-header',
  imports: [RouterLink, TuiButton, TuiIcon],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderComponent {
   protected dialogAuthService = inject(DialogAuthorizationService);
   protected authService = inject(AuthorizationService);
   private readonly router = inject(Router);

   protected logout(): void {
      this.authService.logout();
      this.router.navigateByUrl('/');
   }
}
