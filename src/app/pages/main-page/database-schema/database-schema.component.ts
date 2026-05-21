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
         position: this.copyPosition(tablePositions[table.id]),
         dimension: {
            width,
            height: this.getAdaptiveTableHeight(table)
         },
         data: {
            name: table.name,
            attributes: table.attributes.map(attribute => ({
               name: attribute.name,
               type: this.getTypeName(attribute.typeId),
               isPk: attribute.isPk,
               size: attribute.size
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
      const points = this.getLinkPoints(link);

      if (points.length < 2) {
         return '0 0';
      }

      return this.getOffsetPointPosition(points[0], points[1], this.cardinalityLabelOffset);
   }

   protected getTargetCardinalityPosition(link: Edge): string {
      const points = this.getLinkPoints(link);

      if (points.length < 2) {
         return '0 0';
      }

      return this.getOffsetPointPosition(points[points.length - 1], points[points.length - 2], this.cardinalityLabelOffset);
   }

   protected getCenteredLinkPath(link: Edge): string {
      const points = this.getLinkPoints(link);

      if (points.length === 0) {
         return link.line ?? '';
      }

      return this.getPathFromPoints(points);
   }

   private getLinkPoints(link: Edge): GraphPoint[] {
      const sourceNode = this.getNodeById(link.source);
      const targetNode = this.getNodeById(link.target);

      return sourceNode && targetNode
         ? this.buildLinkRoute(sourceNode, targetNode)
         : [];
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

      edge.points = sourceNode && targetNode
         ? this.buildLinkRoute(sourceNode, targetNode)
         : [];
   }

   private buildLinkRoute(sourceNode: Node, targetNode: Node): GraphPoint[] {
      if (!sourceNode.position || !sourceNode.dimension || !targetNode.position || !targetNode.dimension) {
         return [];
      }

      const deltaX = targetNode.position.x - sourceNode.position.x;
      const deltaY = targetNode.position.y - sourceNode.position.y;

      return Math.abs(deltaY) > Math.abs(deltaX)
         ? this.buildVerticalLinkRoute(sourceNode, targetNode)
         : this.buildHorizontalLinkRoute(sourceNode, targetNode);
   }

   private buildHorizontalLinkRoute(sourceNode: Node, targetNode: Node): GraphPoint[] {
      const direction = sourceNode.position!.x <= targetNode.position!.x ? 1 : -1;
      const source = {
         x: sourceNode.position!.x + direction * sourceNode.dimension!.width / 2,
         y: sourceNode.position!.y
      };
      const target = {
         x: targetNode.position!.x - direction * targetNode.dimension!.width / 2,
         y: targetNode.position!.y
      };
      const middleX = source.x + (target.x - source.x) / 2;

      return [
         source,
         { x: middleX, y: source.y },
         { x: middleX, y: target.y },
         target
      ];
   }

   private buildVerticalLinkRoute(sourceNode: Node, targetNode: Node): GraphPoint[] {
      const direction = sourceNode.position!.y <= targetNode.position!.y ? 1 : -1;
      const source = {
         x: sourceNode.position!.x,
         y: sourceNode.position!.y + direction * sourceNode.dimension!.height / 2
      };
      const target = {
         x: targetNode.position!.x,
         y: targetNode.position!.y - direction * targetNode.dimension!.height / 2
      };
      const middleY = source.y + (target.y - source.y) / 2;

      return [
         source,
         { x: source.x, y: middleY },
         { x: target.x, y: middleY },
         target
      ];
   }

   private getPathFromPoints(points: GraphPoint[]): string {
      const [firstPoint, ...restPoints] = points;

      return [
         `M ${firstPoint.x} ${firstPoint.y}`,
         ...restPoints.map(point => `L ${point.x} ${point.y}`)
      ].join(' ');
   }

   private getOffsetPointPosition(point: GraphPoint, directionPoint: GraphPoint, offset: number): string {
      const deltaX = directionPoint.x - point.x;
      const deltaY = directionPoint.y - point.y;
      const length = Math.hypot(deltaX, deltaY);

      if (length === 0) {
         return `${point.x} ${point.y}`;
      }

      return `${point.x + deltaX / length * offset} ${point.y + deltaY / length * offset}`;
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

      this.databaseSchemaService.updateTablePosition(tableId, this.copyPosition(node.position));
   }

   private isValidPosition(position: NodePosition | undefined): position is NodePosition {
      return typeof position?.x === 'number' && Number.isFinite(position.x) &&
         typeof position.y === 'number' && Number.isFinite(position.y);
   }

   private copyPosition(position: NodePosition): NodePosition;
   private copyPosition(position: NodePosition | undefined): NodePosition | undefined;
   private copyPosition(position: NodePosition | undefined): NodePosition | undefined {
      return position
         ? { x: position.x, y: position.y }
         : undefined;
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
      const longestType = Math.max(0, ...table.attributes.map(attribute => this.getTypeLabelLength(attribute)));
      const titleWidth = table.name.length * 9 + 32;
      const rowWidth = longestAttribute * 8 + longestType * 8 + 82;

      return Math.ceil(Math.max(titleWidth, rowWidth));
   }

   private getAdaptiveTableHeight(table: TableDetails): number {
      return this.tableTopBorderHeight + this.tableHeaderHeight +
         Math.max(table.attributes.length, 1) * this.tableRowHeight;
   }

   private getTypeName(typeId: number): string {
      return this.dataTypeService.dataTypes().find(type => type.id === typeId)?.name ?? `Type #${typeId}`;
   }

   private getTypeLabelLength(attribute: TableDetails['attributes'][number]): number {
      const typeName = this.getTypeName(attribute.typeId);

      return attribute.size > 0
         ? `${typeName}(${attribute.size})`.length
         : typeName.length;
   }

   private getCardinalityLabels(relationship: DatabaseSchemaRelationship): DatabaseSchemaLinkData {
      const cardinality = relationship.cardinality.value;

      return cardinality === 'ONE_TO_ONE' || cardinality === '1:1'
         ? { sourceCardinality: '1', targetCardinality: '1' }
         : { sourceCardinality: '1', targetCardinality: 'n' };
   }
}
