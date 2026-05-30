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

/**
 * Сервис хранит и синхронизирует клиентское состояние схемы базы данных:
 * таблицы, связи, позиции таблиц на диаграмме и признак зафиксированной раскладки.
 */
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

   /**
    * Возвращает сигнал с текущей схемой базы данных.
    *
    * @returns {Signal<DatabaseSchemaDetails | null>} - сигнал текущей схемы или null, если схема не загружена.
    */
   public get schema() {
      return this.schemaSignal;
   }

   /**
    * Возвращает сигнал с сохранёнными позициями таблиц на диаграмме.
    *
    * @returns {Signal<Record<number, NodePosition>>} - сигнал словаря позиций, где ключом является идентификатор таблицы.
    */
   public get tablePositions() {
      return this.tablePositionsSignal;
   }

   /**
    * Возвращает сигнал с признаком зафиксированной раскладки схемы.
    *
    * @returns {Signal<boolean>} - true, если для схемы используются сохранённые или рассчитанные позиции.
    */
   public get layoutFixed() {
      return this.layoutFixedSignal;
   }

   /**
    * Загружает схему базы данных по идентификатору схемы.
    * Если нужная схема уже находится в состоянии сервиса, возвращает её без повторного HTTP-запроса.
    *
    * @param {number} schemeId - идентификатор схемы.
    * @returns {Observable<ApiResponse<DatabaseSchemaDetails>>} - результат загрузки схемы.
    */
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

   /**
    * Устанавливает текущую схему и синхронизирует позиции её таблиц.
    * При сбросе схемы очищает состояние и снимает признак зафиксированной раскладки.
    *
    * @param {DatabaseSchemaDetails | null} schema - новая схема или null для очистки состояния.
    * @returns {void}
    */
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

   /**
    * Фиксирует переданные позиции таблиц, объединяя их с текущими позициями.
    * Если схема загружена, сохраняет результат в localStorage.
    *
    * @param {Record<number, NodePosition>} positions - позиции таблиц, которые нужно зафиксировать.
    * @returns {void}
    */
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

   /**
    * Очищает сохранённые позиции таблиц для текущей схемы и снимает признак зафиксированной раскладки.
    *
    * @returns {void}
    */
   public clearTablePositions(): void {
      const schema = this.schemaSignal();

      this.updateTablePositions({});

      if (schema) {
         this.removeTablePositions(schema.scheme.id);
      }

      this.layoutFixedSignal.set(false);
   }

   /**
    * Обновляет позицию одной таблицы и сохраняет актуальный набор позиций.
    *
    * @param {number} tableId - идентификатор таблицы.
    * @param {NodePosition} position - новая позиция таблицы на диаграмме.
    * @returns {void}
    */
   public updateTablePosition(tableId: number, position: NodePosition): void {
      const schema = this.schemaSignal();

      if (!schema) {
         return;
      }

      const currentPosition = this.tablePositionsSignal()[tableId];

      if (this.arePositionsEqual(currentPosition, position)) {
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

   /**
    * Добавляет таблицу в клиентскую схему без атрибутов.
    *
    * @param {Table} table - созданная таблица.
    * @returns {void}
    */
   public addTable(table: Table): void {
      this.updateTable({
         id: table.id,
         name: table.name,
         attributes: []
      });
   }

   /**
    * Добавляет или обновляет таблицу в текущей схеме и синхронизирует связанные с ней данные отношений.
    *
    * @param {TableDetails} table - детальная модель таблицы.
    * @returns {void}
    */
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

   /**
    * Удаляет таблицу из текущей схемы вместе со связями, в которых она участвует.
    *
    * @param {number} tableId - идентификатор удаляемой таблицы.
    * @returns {void}
    */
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

   /**
    * Добавляет или обновляет связь в текущей схеме.
    * При необходимости преобразует детальную модель связи в модель связи для диаграммы.
    *
    * @param {RelationshipDetails | DatabaseSchemaRelationship} relationship - связь для добавления или обновления.
    * @returns {void}
    */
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

   /**
    * Обновляет название связи в текущей схеме.
    *
    * @param {Relationship} relationship - связь с обновлённым названием.
    * @returns {void}
    */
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

   /**
    * Удаляет связь из текущей схемы.
    *
    * @param {number} relationshipId - идентификатор удаляемой связи.
    * @returns {void}
    */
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

   /**
    * Синхронизирует данные таблицы внутри связи после изменения таблицы.
    *
    * @param {DatabaseSchemaRelationship} relationship - связь, которую нужно проверить.
    * @param {TableDetails} table - обновлённая таблица.
    * @returns {DatabaseSchemaRelationship} - связь с актуальными данными таблицы.
    */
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

   /**
    * Проверяет, является ли связь детальной моделью с атрибутами.
    *
    * @param {RelationshipDetails | DatabaseSchemaRelationship} relationship - проверяемая связь.
    * @returns {boolean} - true, если связь имеет формат RelationshipDetails.
    */
   private isRelationshipDetails(
      relationship: RelationshipDetails | DatabaseSchemaRelationship
   ): relationship is RelationshipDetails {
      return 'attributes' in relationship;
   }

   /**
    * Возвращает тело HTTP-ответа или выбрасывает ошибку, если тело отсутствует.
    *
    * @param {HttpResponse<T>} response - HTTP-ответ.
    * @returns {T} - тело HTTP-ответа.
    */
   private getResponseBody<T>(response: HttpResponse<T>): T {
      if (response.body == null) {
         throw new Error('Server returned an empty response');
      }

      return response.body;
   }

   /**
    * Обновляет позиции таблиц в состоянии сервиса.
    *
    * @param {Record<number, NodePosition>} tablePositions - новый словарь позиций таблиц.
    * @returns {void}
    */
   private updateTablePositions(tablePositions: Record<number, NodePosition>): void {
      this.stateSignal.update(state => ({
         ...state,
         tablePositions
      }));
   }

   /**
    * Синхронизирует позиции таблиц со списком таблиц текущей схемы.
    * Для таблиц без сохранённой позиции подбирает следующую свободную позицию в сетке.
    *
    * @param {number} schemeId - идентификатор схемы.
    * @param {TableDetails[]} tables - актуальный список таблиц схемы.
    * @returns {Record<number, NodePosition>} - словарь синхронизированных позиций таблиц.
    */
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

   /**
    * Загружает сохранённые позиции таблиц из localStorage.
    *
    * @param {number} schemeId - идентификатор схемы.
    * @returns {Record<number, NodePosition>} - сохранённые позиции таблиц или пустой словарь.
    */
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

   /**
    * Сохраняет позиции таблиц в localStorage.
    *
    * @param {number} schemeId - идентификатор схемы.
    * @param {Record<number, NodePosition>} positions - позиции таблиц для сохранения.
    * @returns {void}
    */
   private saveTablePositions(schemeId: number, positions: Record<number, NodePosition>): void {
      this.getStorage()?.setItem(
         this.getTablePositionsStorageKey(schemeId),
         JSON.stringify(this.copyTablePositions(positions))
      );
   }

   /**
    * Удаляет сохранённые позиции таблиц из localStorage.
    *
    * @param {number} schemeId - идентификатор схемы.
    * @returns {void}
    */
   private removeTablePositions(schemeId: number): void {
      this.getStorage()?.removeItem(this.getTablePositionsStorageKey(schemeId));
   }

   /**
    * Формирует ключ localStorage для позиций таблиц конкретной схемы.
    *
    * @param {number} schemeId - идентификатор схемы.
    * @returns {string} - ключ localStorage.
    */
   private getTablePositionsStorageKey(schemeId: number): string {
      return `${this.tablePositionsStorageKeyPrefix}:${schemeId}`;
   }

   /**
    * Подбирает следующую свободную позицию в сетке для новой таблицы.
    *
    * @param {Set<string>} usedPositions - набор уже занятых позиций.
    * @returns {NodePosition} - свободная позиция в сетке.
    */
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

   /**
    * Формирует строковый ключ позиции для сравнения занятых координат.
    *
    * @param {NodePosition} position - позиция таблицы.
    * @returns {string} - ключ позиции в формате x:y.
    */
   private getPositionKey(position: NodePosition): string {
      return `${position.x}:${position.y}`;
   }

   /**
    * Создаёт копию словаря позиций таблиц.
    *
    * @param {Record<number, NodePosition>} positions - исходный словарь позиций.
    * @returns {Record<number, NodePosition>} - новый словарь с копиями позиций.
    */
   private copyTablePositions(positions: Record<number, NodePosition>): Record<number, NodePosition> {
      return Object.fromEntries(
         Object.entries(positions).map(([tableId, position]) => [tableId, this.copyPosition(position)])
      );
   }

   /**
    * Создаёт копию позиции таблицы.
    *
    * @param {NodePosition} position - исходная позиция.
    * @returns {NodePosition} - новая позиция с теми же координатами.
    */
   private copyPosition(position: NodePosition): NodePosition {
      return { x: position.x, y: position.y };
   }

   private arePositionsEqual(first: NodePosition | undefined, second: NodePosition | undefined): boolean {
      return first?.x === second?.x && first?.y === second?.y;
   }

   /**
    * Проверяет, что позиция содержит конечные числовые координаты.
    *
    * @param {NodePosition | undefined} position - проверяемая позиция.
    * @returns {boolean} - true, если позиция пригодна для использования.
    */
   private isValidPosition(position: NodePosition | undefined): position is NodePosition {
      return typeof position?.x === 'number' && Number.isFinite(position.x) &&
         typeof position.y === 'number' && Number.isFinite(position.y);
   }

   /**
    * Возвращает localStorage, если он доступен в текущем окружении.
    *
    * @returns {Storage | null} - объект localStorage или null.
    */
   private getStorage(): Storage | null {
      return typeof localStorage === 'undefined' ? null : localStorage;
   }
}
