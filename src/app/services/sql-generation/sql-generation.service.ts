import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../shared/model/http/api-response.model';
import { GenerateSqlResponse } from '../../shared/model/sql-generation/generate-sql-response.model';
import { SqlDialect } from '../../shared/model/sql-generation/sql-dialect.model';
import { buildErrorResponse } from '../../shared/utils/http-error.utils';

@Injectable({ providedIn: 'root' })
export class SqlGenerationService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;

   public generateSql(schemeId: number, dialect: SqlDialect): Observable<ApiResponse<GenerateSqlResponse>> {
      return this.http.get<GenerateSqlResponse>(`${this.apiUrl}/schemes/${schemeId}/generate_sql`, {
         params: { dialect },
         observe: 'response'
      }).pipe(
         map(response => ({
            status: 'ok',
            statusCode: response.status,
            data: this.getResponseBody(response)
         }) as ApiResponse<GenerateSqlResponse>),
         catchError(error => of(buildErrorResponse<GenerateSqlResponse>(error)))
      );
   }

   private getResponseBody<T>(response: HttpResponse<T>): T {
      if (response.body == null) {
         throw new Error('Server returned an empty response');
      }

      return response.body;
   }
}
