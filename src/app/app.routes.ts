import { Routes } from '@angular/router';
import { SchemePageComponent } from './pages/scheme-page/scheme-page.component';
import { SchemesPageComponent } from './pages/schemes-page/schemes-page.component';
import { WelcomePageComponent } from './pages/welcome-page/welcome-page.component';

export const routes: Routes = [
   {path: 'schemes', component: SchemesPageComponent},
   {path: 'schemes/edit/:id', component: SchemePageComponent},
   {path: '**', component: WelcomePageComponent},
];
