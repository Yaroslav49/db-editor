import { Injectable } from "@angular/core";
import { tuiDialog } from "@taiga-ui/core";
import { AuthorizationComponent } from "../../pages/welcome-page/authorization/authorization.component";
import { RegistrationComponent } from "../../pages/welcome-page/registration/registration.component";

@Injectable({ providedIn: 'root' })
export class DialogAuthorizationService {
   private readonly authDialog = tuiDialog(AuthorizationComponent, {
      dismissible: true,
      size: 's',
   });

   private readonly registerDialog = tuiDialog(RegistrationComponent, {
      dismissible: true,
      size: 's',
   });

   public showAuthDialog(): void {
      this.authDialog().subscribe();
   }

   public showRegisterDialog(): void {
      this.registerDialog().subscribe();
   }
}
