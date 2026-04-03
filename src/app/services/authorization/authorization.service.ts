import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { catchError, map, Observable, of } from "rxjs";
import { jwtDecode } from 'jwt-decode';
import { environment } from "../../../environments/environment";

@Injectable({ providedIn: 'root' })
export class AuthorizationService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;
   
   isLoggedIn: boolean;
   loginName: string = '';

   constructor() {
      var token = localStorage.getItem('jwt');
      this.isLoggedIn = (token != null)
      if (token != null) {
         let decoded = Object(jwtDecode(token));
         console.log(decoded);
         this.loginName = decoded.sub ? decoded.sub : '';
      }
   }

   isAuthenticated(): boolean {
      return this.isLoggedIn;
   }

   login(login: string, password: string): Observable<boolean> {
      var body = { login, password };
      return this.http.post<any>(`${this.apiUrl}/auth/login`, body)
         .pipe(
            map(response => {
               localStorage.setItem('jwt', response.token);
               let decoded = Object(jwtDecode(response.token));
               console.log(decoded);
               this.loginName = decoded.sub ? decoded.sub : '';
               this.isLoggedIn = true;
               return true;
            }),
            catchError(error => {
               this.isLoggedIn = false;
               console.info(error.error.error);
               return of(false);
            })
         );
   }

   logout(): void {
      localStorage.removeItem('jwt');
      this.isLoggedIn = false;
   }

   register(login: string, password: string): Observable<number> {
      var body = { login, password };
      return this.http.post<any>(`${this.apiUrl}/auth/register`, body)
         .pipe(
            map(response => {
               localStorage.setItem('jwt', response.token);
               let decoded = Object(jwtDecode(response.token));
               console.log(decoded);
               this.loginName = decoded.sub ? decoded.sub : '';
               this.isLoggedIn = true;
               return 200;
            }),
            catchError(response => {
               this.isLoggedIn = false;
               return of(response.status);              
            })
         );
   }

}