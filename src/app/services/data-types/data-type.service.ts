import { HttpClient } from "@angular/common/http";
import { inject, Injectable, signal } from "@angular/core";
import { catchError, finalize, map, Observable, of, shareReplay } from "rxjs";
import { environment } from "../../../environments/environment";
import { ApiResponse } from "../../shared/model/http/api-response.model";
import { DataType } from "../../shared/model/data-types/data-type.model";
import { buildErrorResponse } from "../../shared/utils/http-error.utils";

interface DataTypeDto {
   id: number;
   name: string;
   category_id: number;
   size: number;
}

@Injectable({ providedIn: 'root' })
export class DataTypeService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;

   private dataTypesSignal = signal<DataType[]>([]);
   private dataTypesRequest$?: Observable<ApiResponse<DataType[]>>;

   public get dataTypes() {
      return this.dataTypesSignal;
   }

   public updateDataTypes(force = false) {
      this.loadDataTypes(force).subscribe(response => {
         if (response.status === 'ok' && response.data) {
            this.dataTypesSignal.set(response.data);
         }
      });
   }

   public loadDataTypes(force = false): Observable<ApiResponse<DataType[]>> {
      const dataTypes = this.dataTypesSignal();

      if (!force && dataTypes.length > 0) {
         return of({
            status: 'ok',
            statusCode: 200,
            data: dataTypes
         } as ApiResponse<DataType[]>);
      }

      if (!force && this.dataTypesRequest$) {
         return this.dataTypesRequest$;
      }

      this.dataTypesRequest$ = this.http.get<DataTypeDto[]>(`${this.apiUrl}/data-types`, { observe: 'response' })
         .pipe(
            map(response => {
               const dataTypes = (response.body ?? []).map(dataType => this.mapDataType(dataType));
               this.dataTypesSignal.set(dataTypes);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: dataTypes
               } as ApiResponse<DataType[]>;
            }),
            catchError(error => of(buildErrorResponse<DataType[]>(error))),
            finalize(() => {
               this.dataTypesRequest$ = undefined;
            }),
            shareReplay({ bufferSize: 1, refCount: true })
         );

      return this.dataTypesRequest$;
   }

   private mapDataType(dataType: DataTypeDto): DataType {
      return {
         id: dataType.id,
         name: dataType.name,
         categoryId: dataType.category_id,
         size: dataType.size
      };
   }
}
