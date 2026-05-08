import {
   AfterViewInit,
   ChangeDetectionStrategy,
   ChangeDetectorRef,
   Component,
   computed,
   ElementRef,
   inject,
   OnDestroy,
   signal,
   ViewChild
} from '@angular/core';
import {
   Edge,
   GraphComponent,
   Graph,
   Layout,
   NgxGraphModule,
   Node,
   NodePosition
} from '@swimlane/ngx-graph';
import { Subject } from 'rxjs';
import { DatabaseSchemaService } from '../../../services/database-schema/database-schema.service';
import { DataTypeService } from '../../../services/data-types/data-type.service';
import { DatabaseSchemaRelationship } from '../../../shared/model/database-schema/database-schema-relationship.model';
import { TableDetails } from '../../../shared/model/tables/table-details.model';
import { DatabaseTableNodeComponent, DatabaseTableNodeData } from './database-table-node/database-table-node.component';

interface DatabaseSchemaNode extends Node {
   data: DatabaseTableNodeData;
}

interface DatabaseSchemaLinkData {
   sourceCardinality: '1';
   targetCardinality: '1' | 'n';
}

interface DatabaseSchemaLink extends Edge {
   data: DatabaseSchemaLinkData;
}

interface GraphPoint {
   x: number;
   y: number;
}

type GraphNodeEndpoint = string | { id: string };

@Component({
   selector: 'app-database-schema',
   imports: [NgxGraphModule, DatabaseTableNodeComponent],
   templateUrl: './database-schema.component.html',
   styleUrl: './database-schema.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class DatabaseSchemaComponent implements AfterViewInit, OnDestroy {
   private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly changeDetectorRef = inject(ChangeDetectorRef);
   private readonly databaseSchemaService = inject(DatabaseSchemaService);
   private readonly dataTypeService = inject(DataTypeService);

   @ViewChild(GraphComponent)
   private graphComponent?: GraphComponent;

   private readonly cardinalityLabelOffset = 26;
   private readonly tableMinWidth = 230;
   private readonly tableMaxWidth = 320;
   private readonly tableHeaderHeight = 44;
   private readonly tableRowHeight = 43;
   private readonly tableTopBorderHeight = 4;
   private resizeObserver?: ResizeObserver;

   protected view: [number, number] = [900, 520];
   protected readonly containerWidth = signal(this.view[0]);
   protected readonly update$ = new Subject<void>();
   protected readonly schema = this.databaseSchemaService.schema;
   protected readonly tablePositions = this.databaseSchemaService.tablePositions;
   protected readonly layout: Layout = {
      settings: { multigraph: true },
      run: (graph: Graph) => this.updateGraphEdges(graph),
      updateEdge: (graph: Graph, edge: Edge) => this.updateGraphEdge(graph, edge),
      onDragEnd: node => this.saveTablePosition(node)
   };

   protected readonly nodes = computed<DatabaseSchemaNode[]>(() => {
      const schema = this.schema();
      const tables = schema?.tables ?? [];
      const width = this.getAdaptiveTableWidth(tables, this.containerWidth());
      const tablePositions = this.tablePositions();

      return tables.map(table => ({
         id: String(table.id),
         label: table.name,
         position: tablePositions[table.id],
         dimension: {
            width,
            height: this.getAdaptiveTableHeight(table)
         },
         data: {
            name: table.name,
            attributes: table.attributes.map(attribute => ({
               name: attribute.name,
               type: this.getTypeName(attribute.typeId)
            }))
         }
      }));
   });

   protected readonly links = computed<DatabaseSchemaLink[]>(() =>
      (this.schema()?.relationships ?? []).map(relationship => ({
         id: String(relationship.id),
         source: String(relationship.mainTable.id),
         target: String(relationship.subTable.id),
         data: this.getCardinalityLabels(relationship)
      }))
   );

   public ngAfterViewInit(): void {
      this.resizeObserver = new ResizeObserver(([entry]) => {
         if (!entry) {
            return;
         }

         const width = Math.round(entry.contentRect.width);
         const height = Math.round(entry.contentRect.height);

         if (width <= 0 || height <= 0) {
            return;
         }

         this.view = [width, height];
         this.containerWidth.set(width);
         this.changeDetectorRef.markForCheck();
         requestAnimationFrame(() => this.update$.next());
      });

      this.resizeObserver.observe(this.elementRef.nativeElement);
   }

   public ngOnDestroy(): void {
      this.resizeObserver?.disconnect();
      this.update$.complete();
   }

   protected getSourceCardinalityPosition(link: Edge): string {
      const connection = this.getCenteredConnection(link);

      if (!connection) {
         return '0 0';
      }

      return `${connection.source.x + connection.direction * this.cardinalityLabelOffset} ${connection.source.y}`;
   }

   protected getTargetCardinalityPosition(link: Edge): string {
      const connection = this.getCenteredConnection(link);

      if (!connection) {
         return '0 0';
      }

      return `${connection.target.x - connection.direction * this.cardinalityLabelOffset} ${connection.target.y}`;
   }

   protected getCenteredLinkPath(link: Edge): string {
      const connection = this.getCenteredConnection(link);

      if (!connection) {
         return link.line ?? '';
      }

      const middleX = connection.source.x + (connection.target.x - connection.source.x) / 2;

      return [
         `M ${connection.source.x} ${connection.source.y}`,
         `H ${middleX}`,
         `V ${connection.target.y}`,
         `H ${connection.target.x}`
      ].join(' ');
   }

   private getCenteredConnection(link: Edge): { source: GraphPoint; target: GraphPoint; direction: 1 | -1 } | null {
      const sourceNode = this.getNodeById(link.source);
      const targetNode = this.getNodeById(link.target);

      if (!sourceNode || !targetNode || !sourceNode.position || !targetNode.position) {
         return null;
      }

      const direction = sourceNode.position.x <= targetNode.position.x ? 1 : -1;

      return {
         source: {
            x: sourceNode.position.x + direction * sourceNode.dimension!.width / 2,
            y: sourceNode.position.y
         },
         target: {
            x: targetNode.position.x - direction * targetNode.dimension!.width / 2,
            y: targetNode.position.y
         },
         direction
      };
   }

   private getNodeById(nodeId: GraphNodeEndpoint): DatabaseSchemaNode | undefined {
      const id = this.getEndpointId(nodeId);
      const renderedNode = this.graphComponent?.graph?.nodes.find(node => node.id === id);

      return renderedNode as DatabaseSchemaNode | undefined ?? this.nodes().find(node => node.id === id);
   }

   private updateGraphEdges(graph: Graph): Graph {
      for (const edge of graph.edges) {
         this.updateEdgePoints(graph, edge);
      }

      graph.edgeLabels = graph.edges.reduce<Record<string, Edge>>((edgeLabels, edge) => {
         edgeLabels[this.getEdgeLabelKey(edge)] = edge;

         return edgeLabels;
      }, {});

      return graph;
   }

   private updateGraphEdge(graph: Graph, edge: Edge): Graph {
      this.updateEdgePoints(graph, edge);

      graph.edgeLabels = {
         ...graph.edgeLabels,
         [this.getEdgeLabelKey(edge)]: edge
      };

      return graph;
   }

   private updateEdgePoints(graph: Graph, edge: Edge): void {
      const sourceNode = this.getGraphNodeByEndpoint(graph, edge.source);
      const targetNode = this.getGraphNodeByEndpoint(graph, edge.target);

      if (!sourceNode?.position || !sourceNode.dimension || !targetNode?.position || !targetNode.dimension) {
         edge.points = [];
         return;
      }

      const direction = sourceNode.position.x <= targetNode.position.x ? 1 : -1;
      const source = {
         x: sourceNode.position.x + direction * sourceNode.dimension.width / 2,
         y: sourceNode.position.y
      };
      const target = {
         x: targetNode.position.x - direction * targetNode.dimension.width / 2,
         y: targetNode.position.y
      };
      const middleX = source.x + (target.x - source.x) / 2;

      edge.points = [
         source,
         { x: middleX, y: source.y },
         { x: middleX, y: target.y },
         target
      ];
   }

   private getGraphNodeByEndpoint(graph: Graph, endpoint: GraphNodeEndpoint): Node | undefined {
      const id = this.getEndpointId(endpoint);

      return graph.nodes.find(node => node.id === id);
   }

   private getEndpointId(endpoint: GraphNodeEndpoint): string {
      return typeof endpoint === 'string' ? endpoint : endpoint.id;
   }

   private getEdgeLabelKey(edge: Edge): string {
      return `${this.getEndpointId(edge.source)}${this.getEndpointId(edge.target)}${edge.id ?? ''}`;
   }

   private saveTablePosition(node: Node | undefined): void {
      if (!node) {
         return;
      }

      const tableId = Number(node.id);

      if (!Number.isFinite(tableId) || !this.isValidPosition(node.position)) {
         return;
      }

      this.databaseSchemaService.updateTablePosition(tableId, node.position);
   }

   private isValidPosition(position: NodePosition | undefined): position is NodePosition {
      return typeof position?.x === 'number' && Number.isFinite(position.x) &&
         typeof position.y === 'number' && Number.isFinite(position.y);
   }

   private getAdaptiveTableWidth(tables: TableDetails[], containerWidth: number): number {
      if (tables.length === 0) {
         return this.tableMinWidth;
      }

      const contentWidth = Math.max(...tables.map(table => this.getContentTableWidth(table)));
      const containerAwareMaxWidth = Math.max(
         this.tableMinWidth,
         Math.min(this.tableMaxWidth, Math.floor(containerWidth * 0.34))
      );

      return Math.min(Math.max(contentWidth, this.tableMinWidth), containerAwareMaxWidth);
   }

   private getContentTableWidth(table: TableDetails): number {
      const longestAttribute = Math.max(0, ...table.attributes.map(attribute => attribute.name.length));
      const longestType = Math.max(0, ...table.attributes.map(attribute => this.getTypeName(attribute.typeId).length));
      const titleWidth = table.name.length * 9 + 32;
      const rowWidth = longestAttribute * 8 + longestType * 8 + 58;

      return Math.ceil(Math.max(titleWidth, rowWidth));
   }

   private getAdaptiveTableHeight(table: TableDetails): number {
      return this.tableTopBorderHeight + this.tableHeaderHeight +
         Math.max(table.attributes.length, 1) * this.tableRowHeight;
   }

   private getTypeName(typeId: number): string {
      return this.dataTypeService.dataTypes().find(type => type.id === typeId)?.name ?? `Type #${typeId}`;
   }

   private getCardinalityLabels(relationship: DatabaseSchemaRelationship): DatabaseSchemaLinkData {
      const cardinality = relationship.cardinality.value;

      return cardinality === 'ONE_TO_ONE' || cardinality === '1:1'
         ? { sourceCardinality: '1', targetCardinality: '1' }
         : { sourceCardinality: '1', targetCardinality: 'n' };
   }
}
