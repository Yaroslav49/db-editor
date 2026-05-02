import { Routes } from '@angular/router';
import { MainPageComponent } from './pages/main-page/main-page.component';
import { RelationPageComponent } from './pages/relation-page/relation-page.component';
import { SchemePageComponent } from './pages/scheme-page/scheme-page.component';
import { SchemesPageComponent } from './pages/schemes-page/schemes-page.component';
import { TablePageComponent } from './pages/table-page/table-page.component';
import { WelcomePageComponent } from './pages/welcome-page/welcome-page.component';

export const routes: Routes = [
   {path: 'schemes', component: SchemesPageComponent},
   {
      path: 'schemes/edit/:id',
      component: MainPageComponent,
      children: [
         {path: '', component: SchemePageComponent},
         {path: 'table/:table-id', component: TablePageComponent},
         {path: 'relation', component: RelationPageComponent},
         {path: 'relation/:relation-id', component: RelationPageComponent},
      ]
   },
   {path: '**', component: WelcomePageComponent},
];
