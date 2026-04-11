import { HttpClient, HttpResponse } from "@angular/common/http";
import { inject, Injectable, signal } from "@angular/core";
import { catchError, map, Observable, of } from "rxjs";
import { environment } from "../../../environments/environment";
import { ApiResponse } from "../../shared/model/http/api-response.model";
import { SaveTableAttributeRequest } from "../../shared/model/tables/save-table-attribute-request.model";
import { TableAttribute } from "../../shared/model/tables/table-attribute.model";
import { TableDetails } from "../../shared/model/tables/table-details.model";
import { Table } from "../../shared/model/tables/table.model";
import { buildErrorResponse } from "../../shared/utils/http-error.utils";

@Injectable({ providedIn: 'root' })
export class TableService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;

   private tablesSignal = signal<Table[]>([]);
   private currentTableSignal = signal<TableDetails | null>(null);

   public get tables() {
      return this.tablesSignal;
   }

   public get currentTable() {
      return this.currentTableSignal;
   }

   public updateSchemeTables(schemeId: number) {
      this.loadSchemeTables(schemeId).subscribe(response => {
         if (response.status === 'ok' && response.data) {
            this.tablesSignal.set(response.data);
         }
      });
   }

   public loadSchemeTables(schemeId: number): Observable<ApiResponse<Table[]>> {
      return this.http.get<Table[]>(`${this.apiUrl}/tables`, {
         params: { schemeId },
         observe: 'response'
      }).pipe(
         map(response => {
            const tables = response.body ?? [];
            this.tablesSignal.set(tables);

            return {
               status: 'ok',
               statusCode: response.status,
               data: tables
            } as ApiResponse<Table[]>;
         }),
         catchError(error => of(buildErrorResponse<Table[]>(error)))
      );
   }

   public createTable(schemeId: number): Observable<ApiResponse<Table>> {
      return this.http.post<Table>(`${this.apiUrl}/tables/new`, { schemeId }, { observe: 'response' })
         .pipe(
            map(response => {
               const table = this.getResponseBody(response);
               this.tablesSignal.update(tables => [...tables, table]);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: table
               } as ApiResponse<Table>;
            }),
            catchError(error => of(buildErrorResponse<Table>(error)))
         );
   }

   public renameTable(tableId: number, name: string): Observable<ApiResponse<Table>> {
      return this.http.patch<Table>(`${this.apiUrl}/tables/${tableId}/rename`, { name }, { observe: 'response' })
         .pipe(
            map(response => {
               const updatedTable = this.getResponseBody(response);
               this.tablesSignal.update(tables =>
                  tables.map(table => table.id === tableId ? { ...table, name: updatedTable.name } : table)
               );
               this.currentTableSignal.update(table =>
                  table?.id === tableId
                     ? { ...table, name: updatedTable.name }
                     : table
               );

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: updatedTable
               } as ApiResponse<Table>;
            }),
            catchError(error => of(buildErrorResponse<Table>(error)))
         );
   }

   public deleteTable(tableId: number): Observable<ApiResponse<null>> {
      return this.http.delete(`${this.apiUrl}/tables/${tableId}`, { observe: 'response' })
         .pipe(
            map(response => {
               this.tablesSignal.update(tables =>
                  tables.filter(table => table.id !== tableId)
               );
               if (this.currentTableSignal()?.id === tableId) {
                  this.currentTableSignal.set(null);
               }

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: null
               } as ApiResponse<null>;
            }),
            catchError(error => of(buildErrorResponse<null>(error)))
         );
   }

   public loadTable(tableId: number, schemeId: number): Observable<ApiResponse<TableDetails>> {
      return this.http.get<TableDetails>(`${this.apiUrl}/tables/${tableId}`, 
         {
            params: {schemeId},
            observe: 'response'
         })
         .pipe(
            map(response => {
               const table = this.getResponseBody(response);
               this.currentTableSignal.set(table);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: table
               } as ApiResponse<TableDetails>;
            }),
            catchError(error => of(buildErrorResponse<TableDetails>(error)))
         );
   }

   public createAttribute(tableId: number, attribute: SaveTableAttributeRequest): Observable<ApiResponse<TableAttribute>> {
      return this.http.post<TableAttribute>(`${this.apiUrl}/tables/${tableId}/attributes/new`, attribute, { observe: 'response' })
         .pipe(
            map(response => {
               const createdAttribute = this.getResponseBody(response);
               this.currentTableSignal.update(table =>
                  table?.id === tableId
                     ? { ...table, attributes: [...table.attributes, createdAttribute] }
                     : table
               );

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: createdAttribute
               } as ApiResponse<TableAttribute>;
            }),
            catchError(error => of(buildErrorResponse<TableAttribute>(error)))
         );
   }

   public updateAttribute(attributeId: number, attribute: SaveTableAttributeRequest): Observable<ApiResponse<TableAttribute>> {
      return this.http.patch<TableAttribute>(`${this.apiUrl}/tables/attributes/${attributeId}`, attribute, { observe: 'response' })
         .pipe(
            map(response => {
               const updatedAttribute = this.getResponseBody(response);
               this.currentTableSignal.update(table =>
                  table
                     ? {
                        ...table,
                        attributes: table.attributes.map(existingAttribute =>
                           existingAttribute.id === attributeId ? updatedAttribute : existingAttribute
                        )
                     }
                     : table
               );

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: updatedAttribute
               } as ApiResponse<TableAttribute>;
            }),
            catchError(error => of(buildErrorResponse<TableAttribute>(error)))
         );
   }

   public deleteAttribute(attributeId: number): Observable<ApiResponse<null>> {
      return this.http.delete(`${this.apiUrl}/tables/attributes/${attributeId}`, { observe: 'response' })
         .pipe(
            map(response => {
               this.currentTableSignal.update(table =>
                  table
                     ? {
                        ...table,
                        attributes: table.attributes.filter(attribute => attribute.id !== attributeId)
                     }
                     : table
               );

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: null
               } as ApiResponse<null>;
            }),
            catchError(error => of(buildErrorResponse<null>(error)))
         );
   }

   public clearCurrentTable() {
      this.currentTableSignal.set(null);
   }

   private getResponseBody<T>(response: HttpResponse<T>): T {
      if (response.body == null) {
         throw new Error('Server returned an empty response');
      }

      return response.body;
   }
}
