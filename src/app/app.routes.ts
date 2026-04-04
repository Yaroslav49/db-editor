import { Routes } from '@angular/router';
import { SchemesPageComponent } from './pages/schemes-page/schemes-page.component';
import { WelcomePageComponent } from './pages/welcome-page/welcome-page.component';

export const routes: Routes = [
   {path: 'schemes', component: SchemesPageComponent},
   {path: '**', component: WelcomePageComponent},
];
