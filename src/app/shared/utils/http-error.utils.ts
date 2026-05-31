import { HttpErrorResponse } from "@angular/common/http";
import { ApiResponse } from "../model/http/api-response.model";

export function buildErrorResponse<T>(error: HttpErrorResponse | Error): ApiResponse<T> {
   if (error instanceof HttpErrorResponse) {
      return {
         status: 'error',
         statusCode: error.status ?? 0,
         error: getErrorMessage(error)
      };
   }

   return {
      status: 'error',
      statusCode: 0,
      error: error.message || 'Unknown error'
   };
}

export function getErrorMessage(error: HttpErrorResponse): string {

   if (error.error?.message) {
      return error.error.message;
   }

   if (error.message) {
      return error.message;
   }

   return 'Request failed';
}
