export interface ApiResponse<T> {
   status: 'ok' | 'error';
   statusCode: number;
   data?: T;
   error?: string;
}
