import { HttpClient } from "@angular/common/http";
import { inject, Injectable, signal } from "@angular/core";
import { catchError, map, Observable, of } from "rxjs";
import { jwtDecode } from 'jwt-decode';
import { environment } from "../../../environments/environment";

@Injectable({ providedIn: 'root' })
export class AuthorizationService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;
   
   isLoggedIn = signal<boolean>(false);
   loginName = signal<string>('');

   constructor() {
      const token = localStorage.getItem('jwt');
      this.setAuthStateFromToken(token);
   }

   isAuthenticated(): boolean {
      return this.isLoggedIn();
   }

   login(login: string, password: string): Observable<boolean> {
      var body = { login, password };
      return this.http.post<any>(`${this.apiUrl}/auth/login`, body)
         .pipe(
            map(response => {
               localStorage.setItem('jwt', response.token);
               this.setAuthStateFromToken(response.token);
               return true;
            }),
            catchError(error => {
               this.resetAuthState();
               console.info(error.error.error);
               return of(false);
            })
         );
   }

   logout(): void {
      localStorage.removeItem('jwt');
      this.resetAuthState();
   }

   register(login: string, password: string): Observable<number> {
      var body = { login, password };
      return this.http.post<any>(`${this.apiUrl}/auth/register`, body)
         .pipe(
            map(response => {
               localStorage.setItem('jwt', response.token);
               this.setAuthStateFromToken(response.token);
               return 200;
            }),
            catchError(response => {
               this.resetAuthState();
               return of(response.status);              
            })
         );
   }

   private setAuthStateFromToken(token: string | null): void {
      if (!token) {
         this.resetAuthState();
         return;
      }

      const decoded = Object(jwtDecode(token));
      this.loginName.set(decoded.sub ? decoded.sub : '');
      this.isLoggedIn.set(true);
   }

   private resetAuthState(): void {
      this.loginName.set('');
      this.isLoggedIn.set(false);
   }

}
