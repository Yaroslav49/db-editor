import { HttpClient, HttpErrorResponse, HttpResponse } from "@angular/common/http";
import { inject, Injectable, signal } from "@angular/core";
import { catchError, map, Observable, of } from "rxjs";
import { environment } from "../../../environments/environment";
import { ApiResponse } from "../../shared/model/http/api-response.model";
import { Scheme } from "../../shared/model/schemes/scheme.model";

@Injectable({ providedIn: 'root' })
export class SchemeService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;

   private schemesSignal = signal<Scheme[]>([]);

   public get schemes() {
      return this.schemesSignal;
   }

   public updateUserSchemes() {
      this.loadUserSchemes().subscribe(response => {
         if (response.status === 'ok' && response.data) {
            this.schemesSignal.set(response.data);
         }
      });
   }

   public loadUserSchemes(): Observable<ApiResponse<Scheme[]>> {
      return this.http.get<Scheme[]>(`${this.apiUrl}/schemes`, { observe: 'response' })
         .pipe(
            map(response => {
               const schemes = response.body ?? [];
               this.schemesSignal.set(schemes);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: schemes
               } as ApiResponse<Scheme[]>;
            }),
            catchError(error => of(this.buildErrorResponse<Scheme[]>(error)))
         );
   }

   public createScheme(): Observable<ApiResponse<Scheme>> {
      return this.http.post<Scheme>(`${this.apiUrl}/schemes/new`, {}, { observe: 'response' })
         .pipe(
            map(response => {
               const scheme = this.getResponseBody(response);
               this.schemesSignal.update(schemes => [...schemes, scheme]);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: scheme
               } as ApiResponse<Scheme>;
            }),
            catchError(error => of(this.buildErrorResponse<Scheme>(error)))
         );
   }

   public renameScheme(schemeId: number, name: string): Observable<ApiResponse<Scheme>> {
      return this.http.patch<Scheme>(`${this.apiUrl}/schemes/${schemeId}/rename`, { name }, { observe: 'response' })
         .pipe(
            map(response => {
               const updatedScheme = this.getResponseBody(response);
               this.schemesSignal.update(schemes =>
                  schemes.map(scheme => scheme.id === schemeId ? updatedScheme : scheme)
               );

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: updatedScheme
               } as ApiResponse<Scheme>;
            }),
            catchError(error => of(this.buildErrorResponse<Scheme>(error)))
         );
   }

   public deleteScheme(schemeId: number): Observable<ApiResponse<null>> {
      return this.http.delete(`${this.apiUrl}/schemes/${schemeId}`, { observe: 'response' })
         .pipe(
            map(response => {
               this.schemesSignal.update(schemes =>
                  schemes.filter(scheme => scheme.id !== schemeId)
               );

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: null
               } as ApiResponse<null>;
            }),
            catchError(error => of(this.buildErrorResponse<null>(error)))
         );
   }

   private getResponseBody<T>(response: HttpResponse<T>): T {
      if (response.body == null) {
         throw new Error('Server returned an empty response');
      }

      return response.body;
   }

   private buildErrorResponse<T>(error: HttpErrorResponse | Error): ApiResponse<T> {
      if (error instanceof HttpErrorResponse) {
         return {
            status: 'error',
            statusCode: error.status ?? 0,
            error: this.getErrorMessage(error)
         };
      }

      return {
         status: 'error',
         statusCode: 0,
         error: error.message || 'Unknown error'
      };
   }

   private getErrorMessage(error: HttpErrorResponse): string {
      if (typeof error.error === 'string' && error.error.trim()) {
         return error.error;
      }

      if (error.error?.error) {
         return error.error.error;
      }

      if (error.error?.message) {
         return error.error.message;
      }

      if (error.message) {
         return error.message;
      }

      return 'Request failed';
   }
}
