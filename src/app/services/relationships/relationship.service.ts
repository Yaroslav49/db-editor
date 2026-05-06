import { HttpClient, HttpResponse } from "@angular/common/http";
import { inject, Injectable, signal } from "@angular/core";
import { catchError, map, Observable, of } from "rxjs";
import { environment } from "../../../environments/environment";
import { DatabaseSchemaService } from "../database-schema/database-schema.service";
import { ApiResponse } from "../../shared/model/http/api-response.model";
import { RelationshipDetails } from "../../shared/model/relationships/relationship-details.model";
import { Relationship } from "../../shared/model/relationships/relationship.model";
import { SaveRelationshipRequest } from "../../shared/model/relationships/save-relationship-request.model";
import { buildErrorResponse } from "../../shared/utils/http-error.utils";

@Injectable({ providedIn: 'root' })
export class RelationshipService {
   private readonly http = inject(HttpClient);
   private readonly databaseSchemaService = inject(DatabaseSchemaService);
   private readonly apiUrl = environment.apiUrl;

   private relationshipsSignal = signal<Relationship[]>([]);
   private currentRelationshipSignal = signal<RelationshipDetails | null>(null);

   public get relationships() {
      return this.relationshipsSignal;
   }

   public get currentRelationship() {
      return this.currentRelationshipSignal;
   }

   public updateSchemeRelationships(schemeId: number) {
      this.loadSchemeRelationships(schemeId).subscribe(response => {
         if (response.status === 'ok' && response.data) {
            this.relationshipsSignal.set(response.data);
         }
      });
   }

   public loadSchemeRelationships(schemeId: number): Observable<ApiResponse<Relationship[]>> {
      return this.http.get<Relationship[]>(`${this.apiUrl}/relationships`, {
         params: { schemeId },
         observe: 'response'
      }).pipe(
         map(response => {
            const relationships = response.body ?? [];
            this.relationshipsSignal.set(relationships);

            return {
               status: 'ok',
               statusCode: response.status,
               data: relationships
            } as ApiResponse<Relationship[]>;
         }),
         catchError(error => of(buildErrorResponse<Relationship[]>(error)))
      );
   }

   public loadRelationship(relationshipId: number, schemeId: number): Observable<ApiResponse<RelationshipDetails>> {
      return this.http.get<RelationshipDetails>(`${this.apiUrl}/relationships/${relationshipId}`, {
         params: { schemeId },
         observe: 'response'
      }).pipe(
         map(response => {
               const relationship = this.getResponseBody(response);
               this.currentRelationshipSignal.set(relationship);

               return {
               status: 'ok',
               statusCode: response.status,
               data: relationship
            } as ApiResponse<RelationshipDetails>;
         }),
         catchError(error => of(buildErrorResponse<RelationshipDetails>(error)))
      );
   }

   public createRelationship(
      schemeId: number,
      relationship: SaveRelationshipRequest
   ): Observable<ApiResponse<RelationshipDetails>> {
      return this.http.post<RelationshipDetails>(`${this.apiUrl}/relationships/new`, relationship, {
         params: { schemeId },
         observe: 'response'
      }).pipe(
         map(response => {
               const createdRelationship = this.getResponseBody(response);
               this.currentRelationshipSignal.set(createdRelationship);
               this.databaseSchemaService.updateRelationship(createdRelationship);
               this.relationshipsSignal.update(relationships => [
               ...relationships,
               { id: createdRelationship.id, name: createdRelationship.name }
            ]);

            return {
               status: 'ok',
               statusCode: response.status,
               data: createdRelationship
            } as ApiResponse<RelationshipDetails>;
         }),
         catchError(error => of(buildErrorResponse<RelationshipDetails>(error)))
      );
   }

   public renameRelationship(relationshipId: number, name: string): Observable<ApiResponse<Relationship>> {
      return this.http.patch<Relationship>(`${this.apiUrl}/relationships/${relationshipId}/rename`, { name }, { observe: 'response' })
         .pipe(
            map(response => {
               const updatedRelationship = this.getResponseBody(response);
               this.relationshipsSignal.update(relationships =>
                  relationships.map(relationship =>
                     relationship.id === relationshipId
                        ? { ...relationship, name: updatedRelationship.name }
                        : relationship
                  )
               );
               this.currentRelationshipSignal.update(relationship =>
                  relationship?.id === relationshipId
                     ? { ...relationship, name: updatedRelationship.name }
                     : relationship
               );
               this.databaseSchemaService.updateRelationshipName(updatedRelationship);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: updatedRelationship
               } as ApiResponse<Relationship>;
            }),
            catchError(error => of(buildErrorResponse<Relationship>(error)))
         );
   }

   public updateRelationship(
      relationshipId: number,
      schemeId: number,
      relationship: SaveRelationshipRequest
   ): Observable<ApiResponse<RelationshipDetails>> {
      return this.http.put<RelationshipDetails>(`${this.apiUrl}/relationships/${relationshipId}/update`, relationship, {
         params: { schemeId },
         observe: 'response'
      }).pipe(
         map(response => {
               const updatedRelationship = this.getResponseBody(response);
               this.currentRelationshipSignal.set(updatedRelationship);
               this.databaseSchemaService.updateRelationship(updatedRelationship);
               this.relationshipsSignal.update(relationships =>
               relationships.map(relationship =>
                  relationship.id === relationshipId
                     ? { ...relationship, name: updatedRelationship.name }
                     : relationship
               )
            );

            return {
               status: 'ok',
               statusCode: response.status,
               data: updatedRelationship
            } as ApiResponse<RelationshipDetails>;
         }),
         catchError(error => of(buildErrorResponse<RelationshipDetails>(error)))
      );
   }

   public deleteRelationship(relationshipId: number): Observable<ApiResponse<null>> {
      return this.http.delete(`${this.apiUrl}/relationships/${relationshipId}`, { observe: 'response' })
         .pipe(
            map(response => {
               this.relationshipsSignal.update(relationships =>
                  relationships.filter(relationship => relationship.id !== relationshipId)
               );
               this.databaseSchemaService.removeRelationship(relationshipId);
               if (this.currentRelationshipSignal()?.id === relationshipId) {
                  this.currentRelationshipSignal.set(null);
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

   public clearCurrentRelationship() {
      this.currentRelationshipSignal.set(null);
   }

   private getResponseBody<T>(response: HttpResponse<T>): T {
      if (response.body == null) {
         throw new Error('Server returned an empty response');
      }

      return response.body;
   }
}
