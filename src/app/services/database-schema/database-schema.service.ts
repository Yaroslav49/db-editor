import { HttpClient, HttpResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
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

interface DatabaseSchemaState {
   schema: DatabaseSchemaDetails | null;
   tablePositions: Record<number, NodePosition>;
}

@Injectable({ providedIn: 'root' })
export class DatabaseSchemaService {
   private readonly http = inject(HttpClient);
   private readonly apiUrl = environment.apiUrl;
   private readonly tablePositionsStorageKeyPrefix = 'database-schema-table-positions';
   private readonly gridStartX = 160;
   private readonly gridStartY = 120;
   private readonly gridColumnGap = 380;
   private readonly gridRowGap = 260;
   private readonly gridColumns = 3;

   private readonly stateSignal = signal<DatabaseSchemaState>({
      schema: null,
      tablePositions: {}
   });
   private readonly schemaSignal = computed(() => this.stateSignal().schema);
   private readonly tablePositionsSignal = computed(() => this.stateSignal().tablePositions);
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
      const currentSchema = this.schemaSignal();

      if (currentSchema?.scheme.id === schemeId) {
         return of({
            status: 'ok',
            statusCode: 200,
            data: currentSchema
         } as ApiResponse<DatabaseSchemaDetails>);
      }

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
      if (!schema) {
         this.stateSignal.set({
            schema: null,
            tablePositions: {}
         });
         this.layoutFixedSignal.set(false);
         return;
      }

      const positions = this.getSyncedTablePositions(schema.scheme.id, schema.tables);
      this.stateSignal.set({
         schema,
         tablePositions: positions
      });
      this.layoutFixedSignal.set(true);
   }

   public fixTablePositions(positions: Record<number, NodePosition>): void {
      const schema = this.schemaSignal();
      const nextPositions = {
         ...this.tablePositionsSignal(),
         ...this.copyTablePositions(positions)
      };

      this.updateTablePositions(nextPositions);

      if (schema) {
         this.saveTablePositions(schema.scheme.id, nextPositions);
      }

      this.layoutFixedSignal.set(true);
   }

   public clearTablePositions(): void {
      const schema = this.schemaSignal();

      this.updateTablePositions({});

      if (schema) {
         this.removeTablePositions(schema.scheme.id);
      }

      this.layoutFixedSignal.set(false);
   }

   public updateTablePosition(tableId: number, position: NodePosition): void {
      const schema = this.schemaSignal();

      if (!schema) {
         return;
      }

      const positions = {
         ...this.tablePositionsSignal(),
         [tableId]: this.copyPosition(position)
      };

      this.updateTablePositions(positions);
      this.saveTablePositions(schema.scheme.id, positions);
      this.layoutFixedSignal.set(true);
   }

   public addTable(table: Table): void {
      this.updateTable({
         id: table.id,
         name: table.name,
         attributes: []
      });
   }

   public updateTable(table: TableDetails): void {
      this.stateSignal.update(state => {
         if (!state.schema) {
            return state;
         }

         const schema = state.schema;
         const existingTable = schema.tables.some(item => item.id === table.id);
         const tables = existingTable
            ? schema.tables.map(item => item.id === table.id ? table : item)
            : [...schema.tables, table];
         const relationships = schema.relationships.map(relationship =>
            this.syncRelationshipTableData(relationship, table)
         );
         const positions = this.getSyncedTablePositions(schema.scheme.id, tables);

         return {
            schema: {
               ...schema,
               tables,
               relationships
            },
            tablePositions: positions
         };
      });
   }

   public removeTable(tableId: number): void {
      this.stateSignal.update(state => {
         if (!state.schema) {
            return state;
         }

         const schema = {
            ...state.schema,
            tables: state.schema.tables.filter(table => table.id !== tableId),
            relationships: state.schema.relationships.filter(relationship =>
               relationship.mainTable.id !== tableId && relationship.subTable.id !== tableId
            )
         };
         const positions = this.getSyncedTablePositions(schema.scheme.id, schema.tables);

         return {
            schema,
            tablePositions: positions
         };
      });
   }

   public updateRelationship(relationship: RelationshipDetails | DatabaseSchemaRelationship): void {
      const schemaRelationship = this.isRelationshipDetails(relationship)
         ? mapRelationshipDetailsToSchemaRelationship(relationship)
         : relationship;

      this.stateSignal.update(state => {
         if (!state.schema) {
            return state;
         }

         const existingRelationship = state.schema.relationships.some(item => item.id === schemaRelationship.id);
         const relationships = existingRelationship
            ? state.schema.relationships.map(item => item.id === schemaRelationship.id ? schemaRelationship : item)
            : [...state.schema.relationships, schemaRelationship];

         return {
            ...state,
            schema: {
               ...state.schema,
               relationships
            }
         };
      });
   }

   public updateRelationshipName(relationship: Relationship): void {
      this.stateSignal.update(state => {
         if (!state.schema) {
            return state;
         }

         return {
            ...state,
            schema: {
               ...state.schema,
               relationships: state.schema.relationships.map(item =>
                  item.id === relationship.id ? { ...item, name: relationship.name } : item
               )
            }
         };
      });
   }

   public removeRelationship(relationshipId: number): void {
      this.stateSignal.update(state => {
         if (!state.schema) {
            return state;
         }

         return {
            ...state,
            schema: {
               ...state.schema,
               relationships: state.schema.relationships.filter(relationship => relationship.id !== relationshipId)
            }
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

   private updateTablePositions(tablePositions: Record<number, NodePosition>): void {
      this.stateSignal.update(state => ({
         ...state,
         tablePositions
      }));
   }

   private getSyncedTablePositions(schemeId: number, tables: TableDetails[]): Record<number, NodePosition> {
      const savedPositions = this.loadTablePositions(schemeId);
      const syncedPositions: Record<number, NodePosition> = {};
      const usedPositions = new Set<string>();

      for (const table of tables) {
         const savedPosition = savedPositions[table.id];
         const position = this.isValidPosition(savedPosition)
            ? this.copyPosition(savedPosition)
            : this.getNextGridPosition(usedPositions);

         syncedPositions[table.id] = position;
         usedPositions.add(this.getPositionKey(position));
      }

      this.saveTablePositions(schemeId, syncedPositions);

      return syncedPositions;
   }

   private loadTablePositions(schemeId: number): Record<number, NodePosition> {
      const storage = this.getStorage();

      if (!storage) {
         return {};
      }

      const value = storage.getItem(this.getTablePositionsStorageKey(schemeId));

      if (!value) {
         return {};
      }

      try {
         return JSON.parse(value) as Record<number, NodePosition>;
      } catch {
         return {};
      }
   }

   private saveTablePositions(schemeId: number, positions: Record<number, NodePosition>): void {
      this.getStorage()?.setItem(
         this.getTablePositionsStorageKey(schemeId),
         JSON.stringify(this.copyTablePositions(positions))
      );
   }

   private removeTablePositions(schemeId: number): void {
      this.getStorage()?.removeItem(this.getTablePositionsStorageKey(schemeId));
   }

   private getTablePositionsStorageKey(schemeId: number): string {
      return `${this.tablePositionsStorageKeyPrefix}:${schemeId}`;
   }

   private getNextGridPosition(usedPositions: Set<string>): NodePosition {
      let index = 0;

      while (true) {
         const position = {
            x: this.gridStartX + index % this.gridColumns * this.gridColumnGap,
            y: this.gridStartY + Math.floor(index / this.gridColumns) * this.gridRowGap
         };

         if (!usedPositions.has(this.getPositionKey(position))) {
            return position;
         }

         index++;
      }
   }

   private getPositionKey(position: NodePosition): string {
      return `${position.x}:${position.y}`;
   }

   private copyTablePositions(positions: Record<number, NodePosition>): Record<number, NodePosition> {
      return Object.fromEntries(
         Object.entries(positions).map(([tableId, position]) => [tableId, this.copyPosition(position)])
      );
   }

   private copyPosition(position: NodePosition): NodePosition {
      return { x: position.x, y: position.y };
   }

   private isValidPosition(position: NodePosition | undefined): position is NodePosition {
      return typeof position?.x === 'number' && Number.isFinite(position.x) &&
         typeof position.y === 'number' && Number.isFinite(position.y);
   }

   private getStorage(): Storage | null {
      return typeof localStorage === 'undefined' ? null : localStorage;
   }
}
