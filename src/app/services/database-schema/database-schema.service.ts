import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { NodePosition } from '@swimlane/ngx-graph';
import { catchError, map, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DatabaseSchemaDetails } from '../../shared/model/database-schema/database-schema-details.model';
import {
   DatabaseSchemaRelationship,
   mapRelationshipDetailsToSchemaRelationship
} from '../../shared/model/database-schema/database-schema-relationship.model';
import { ApiResponse } from '../../shared/model/http/api-response.model';
import { RelationshipDetails } from '../../shared/model/relationships/relationship-details.model';
import { Relationship } from '../../shared/model/relationships/relationship.model';
import { Table } from '../../shared/model/tables/table.model';
import { TableDetails } from '../../shared/model/tables/table-details.model';
import { buildErrorResponse } from '../../shared/utils/http-error.utils';

@Injectable({ providedIn: 'root' })
export class DatabaseSchemaService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;

   private readonly schemaSignal = signal<DatabaseSchemaDetails | null>(null);
   private readonly tablePositionsSignal = signal<Record<number, NodePosition>>({});
   private readonly layoutFixedSignal = signal(false);

   public get schema() {
      return this.schemaSignal;
   }

   public get tablePositions() {
      return this.tablePositionsSignal;
   }

   public get layoutFixed() {
      return this.layoutFixedSignal;
   }

   public loadSchema(schemeId: number): Observable<ApiResponse<DatabaseSchemaDetails>> {
      return this.http.get<DatabaseSchemaDetails>(`${this.apiUrl}/schemes/${schemeId}`, { observe: 'response' })
         .pipe(
            map(response => {
               const schema = this.getResponseBody(response);
               this.setSchema(schema);

               return {
                  status: 'ok',
                  statusCode: response.status,
                  data: schema
               } as ApiResponse<DatabaseSchemaDetails>;
            }),
            catchError(error => of(buildErrorResponse<DatabaseSchemaDetails>(error)))
         );
   }

   public setSchema(schema: DatabaseSchemaDetails | null): void {
      this.schemaSignal.set(schema);
      this.tablePositionsSignal.set({});
      this.layoutFixedSignal.set(false);
   }

   public fixTablePositions(positions: Record<number, NodePosition>): void {
      this.tablePositionsSignal.set({
         ...this.tablePositionsSignal(),
         ...positions
      });
      this.layoutFixedSignal.set(true);
   }

   public clearTablePositions(): void {
      this.tablePositionsSignal.set({});
      this.layoutFixedSignal.set(false);
   }

   public addTable(table: Table): void {
      this.updateTable({
         id: table.id,
         name: table.name,
         attributes: []
      });
   }

   public updateTable(table: TableDetails): void {
      this.schemaSignal.update(schema => {
         if (!schema) {
            return schema;
         }

         const existingTable = schema.tables.some(item => item.id === table.id);
         const tables = existingTable
            ? schema.tables.map(item => item.id === table.id ? table : item)
            : [...schema.tables, table];
         const relationships = schema.relationships.map(relationship =>
            this.syncRelationshipTableData(relationship, table)
         );

         return {
            ...schema,
            tables,
            relationships
         };
      });
   }

   public removeTable(tableId: number): void {
      this.schemaSignal.update(schema => {
         if (!schema) {
            return schema;
         }

         return {
            ...schema,
            tables: schema.tables.filter(table => table.id !== tableId),
            relationships: schema.relationships.filter(relationship =>
               relationship.mainTable.id !== tableId && relationship.subTable.id !== tableId
            )
         };
      });
   }

   public updateRelationship(relationship: RelationshipDetails | DatabaseSchemaRelationship): void {
      const schemaRelationship = this.isRelationshipDetails(relationship)
         ? mapRelationshipDetailsToSchemaRelationship(relationship)
         : relationship;

      this.schemaSignal.update(schema => {
         if (!schema) {
            return schema;
         }

         const existingRelationship = schema.relationships.some(item => item.id === schemaRelationship.id);
         const relationships = existingRelationship
            ? schema.relationships.map(item => item.id === schemaRelationship.id ? schemaRelationship : item)
            : [...schema.relationships, schemaRelationship];

         return {
            ...schema,
            relationships
         };
      });
   }

   public updateRelationshipName(relationship: Relationship): void {
      this.schemaSignal.update(schema => {
         if (!schema) {
            return schema;
         }

         return {
            ...schema,
            relationships: schema.relationships.map(item =>
               item.id === relationship.id ? { ...item, name: relationship.name } : item
            )
         };
      });
   }

   public removeRelationship(relationshipId: number): void {
      this.schemaSignal.update(schema => {
         if (!schema) {
            return schema;
         }

         return {
            ...schema,
            relationships: schema.relationships.filter(relationship => relationship.id !== relationshipId)
         };
      });
   }

   private syncRelationshipTableData(
      relationship: DatabaseSchemaRelationship,
      table: TableDetails
   ): DatabaseSchemaRelationship {
      const isMainTable = relationship.mainTable.id === table.id;
      const isSubTable = relationship.subTable.id === table.id;

      if (!isMainTable && !isSubTable) {
         return relationship;
      }

      return {
         ...relationship,
         mainTable: isMainTable ? { ...relationship.mainTable, name: table.name } : relationship.mainTable,
         subTable: isSubTable ? { ...relationship.subTable, name: table.name } : relationship.subTable
      };
   }

   private isRelationshipDetails(
      relationship: RelationshipDetails | DatabaseSchemaRelationship
   ): relationship is RelationshipDetails {
      return 'attributes' in relationship;
   }

   private getResponseBody<T>(response: HttpResponse<T>): T {
      if (response.body == null) {
         throw new Error('Server returned an empty response');
      }

      return response.body;
   }
}
