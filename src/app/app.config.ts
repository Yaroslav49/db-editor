import { provideEventPlugins } from "@taiga-ui/event-plugins";
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router'
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from "@angular/common/http";
import { routes } from './app.routes';
import { JwtInterceptor } from "./services/authorization/jwt-interceptor";

export const appConfig: ApplicationConfig = {
   providers: [
      provideHttpClient(
         withInterceptorsFromDi(),
      ),
      provideZoneChangeDetection({ eventCoalescing: true }),
      provideRouter(routes),
      {
         provide: HTTP_INTERCEPTORS,
         useClass: JwtInterceptor,
         multi: true
      },
      provideEventPlugins()
   ]
};
