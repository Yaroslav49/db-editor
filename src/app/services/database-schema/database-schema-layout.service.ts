import { Injectable } from '@angular/core';
import { Edge, Node } from '@swimlane/ngx-graph';

export interface GraphPoint {
   x: number;
   y: number;
}

/**
 * Сервис рассчитывает геометрию связей между таблицами на схеме базы данных:
 * маршруты линий, SVG-пути и позиции подписей кратности.
 */
@Injectable({ providedIn: 'root' })
export class DatabaseSchemaLayoutService {
   /**
    * Если у узлов есть позиция и размеры, строит маршрут связи между ними.
    * Направление маршрута выбирается по большей дистанции между центрами узлов.
    *
    * @param {Node} sourceNode - исходный узел связи.
    * @param {Node} targetNode - целевой узел связи.
    * @returns {GraphPoint[]} - точки маршрута связи или пустой массив, если геометрия узлов недоступна.
    */
   public buildLinkRoute(sourceNode: Node, targetNode: Node): GraphPoint[] {
      if (!sourceNode.position || !sourceNode.dimension || !targetNode.position || !targetNode.dimension) {
         return [];
      }

      const deltaX = targetNode.position.x - sourceNode.position.x;
      const deltaY = targetNode.position.y - sourceNode.position.y;

      return Math.abs(deltaY) > Math.abs(deltaX)
         ? this.buildVerticalLinkRoute(sourceNode, targetNode)
         : this.buildHorizontalLinkRoute(sourceNode, targetNode);
   }

   /**
    * Строит ломаную линию для связи, которая выходит из боковой стороны исходного узла
    * и входит в боковую сторону целевого узла.
    *
    * @param {Node} sourceNode - исходный узел связи.
    * @param {Node} targetNode - целевой узел связи.
    * @returns {GraphPoint[]} - точки горизонтального маршрута связи.
    */
   public buildHorizontalLinkRoute(sourceNode: Node, targetNode: Node): GraphPoint[] {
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

   /**
    * Строит ломаную линию для связи, которая выходит из верхней или нижней стороны исходного узла
    * и входит в противоположную сторону целевого узла.
    *
    * @param {Node} sourceNode - исходный узел связи.
    * @param {Node} targetNode - целевой узел связи.
    * @returns {GraphPoint[]} - точки вертикального маршрута связи.
    */
   public buildVerticalLinkRoute(sourceNode: Node, targetNode: Node): GraphPoint[] {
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

   /**
    * Возвращает SVG-путь по рассчитанным точкам маршрута.
    * Если точек нет, использует путь, который уже был рассчитан ngx-graph.
    *
    * @param {Edge} link - связь ngx-graph с резервным SVG-путём.
    * @param {GraphPoint[]} points - точки рассчитанного маршрута связи.
    * @returns {string} - SVG-путь для отрисовки связи.
    */
   public getCenteredLinkPath(link: Edge, points: GraphPoint[]): string {
      if (points.length === 0) {
         return link.line ?? '';
      }

      return this.getPathFromPoints(points);
   }

   /**
    * Рассчитывает позицию подписи кратности у начальной точки связи.
    * Подпись смещается внутрь первого сегмента маршрута на переданное расстояние.
    *
    * @param {GraphPoint[]} points - точки маршрута связи.
    * @param {number} offset - расстояние смещения подписи от начальной точки.
    * @returns {string} - координаты подписи в формате SVG translate.
    */
   public getSourceCardinalityPosition(points: GraphPoint[], offset: number): string {
      if (points.length < 2) {
         return '0 0';
      }

      return this.getOffsetPointPosition(points[0], points[1], offset);
   }

   /**
    * Рассчитывает позицию подписи кратности у конечной точки связи.
    * Подпись смещается внутрь последнего сегмента маршрута на переданное расстояние.
    *
    * @param {GraphPoint[]} points - точки маршрута связи.
    * @param {number} offset - расстояние смещения подписи от конечной точки.
    * @returns {string} - координаты подписи в формате SVG translate.
    */
   public getTargetCardinalityPosition(points: GraphPoint[], offset: number): string {
      if (points.length < 2) {
         return '0 0';
      }

      return this.getOffsetPointPosition(points[points.length - 1], points[points.length - 2], offset);
   }

   /**
    * Преобразует набор точек маршрута в SVG-команды перемещения и линий.
    *
    * @param {GraphPoint[]} points - точки маршрута связи.
    * @returns {string} - строка SVG path с командами M и L.
    */
   public getPathFromPoints(points: GraphPoint[]): string {
      const [firstPoint, ...restPoints] = points;

      return [
         `M ${firstPoint.x} ${firstPoint.y}`,
         ...restPoints.map(point => `L ${point.x} ${point.y}`)
      ].join(' ');
   }

   /**
    * Возвращает точку, смещённую от исходной в направлении соседней точки на заданное расстояние.
    * Если направление невозможно определить, возвращает координаты исходной точки.
    *
    * @param {GraphPoint} point - исходная точка.
    * @param {GraphPoint} directionPoint - точка, задающая направление смещения.
    * @param {number} offset - расстояние смещения от исходной точки.
    * @returns {string} - координаты смещённой точки в формате SVG translate.
    */
   public getOffsetPointPosition(point: GraphPoint, directionPoint: GraphPoint, offset: number): string {
      const deltaX = directionPoint.x - point.x;
      const deltaY = directionPoint.y - point.y;
      const length = Math.hypot(deltaX, deltaY);

      if (length === 0) {
         return `${point.x} ${point.y}`;
      }

      return `${point.x + deltaX / length * offset} ${point.y + deltaY / length * offset}`;
   }
}
