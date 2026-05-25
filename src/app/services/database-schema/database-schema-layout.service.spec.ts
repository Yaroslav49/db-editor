import { Edge, Node } from '@swimlane/ngx-graph';
import { DatabaseSchemaLayoutService, GraphPoint } from './database-schema-layout.service';

describe('DatabaseSchemaLayoutService', () => {
   let service: DatabaseSchemaLayoutService;

   beforeEach(() => {
      service = new DatabaseSchemaLayoutService();
   });

   it('Если расстояние по горизонтали больше, то строится горизонтальный маршрут', () => {
      const sourceNode = createNode(0, 0, 100, 40);
      const targetNode = createNode(300, 100, 80, 60);

      expect(service.buildLinkRoute(sourceNode, targetNode)).toEqual([
         { x: 50, y: 0 },
         { x: 155, y: 0 },
         { x: 155, y: 100 },
         { x: 260, y: 100 }
      ]);
   });

   it('Если расстояние по вертикали больше, то строится вертикальный маршрут', () => {
      const sourceNode = createNode(0, 0, 100, 40);
      const targetNode = createNode(100, 300, 80, 60);

      expect(service.buildLinkRoute(sourceNode, targetNode)).toEqual([
         { x: 0, y: 20 },
         { x: 0, y: 145 },
         { x: 100, y: 145 },
         { x: 100, y: 270 }
      ]);
   });

   it('Если у узлов нет отрисованной геометрии, то возвращается пустой маршрут', () => {
      const sourceNode = { id: 'source' } as Node;
      const targetNode = createNode(100, 300, 80, 60);

      expect(service.buildLinkRoute(sourceNode, targetNode)).toEqual([]);
   });

   it('Если переданы точки маршрута, то строится SVG-путь по этим точкам', () => {
      const edge = { line: 'M 0 0 L 1 1' } as Edge;
      const points: GraphPoint[] = [
         { x: 10, y: 20 },
         { x: 30, y: 20 },
         { x: 30, y: 40 }
      ];

      expect(service.getCenteredLinkPath(edge, points)).toBe('M 10 20 L 30 20 L 30 40');
   });

   it('Если точки маршрута отсутствуют, то используется путь из связи', () => {
      const edge = { line: 'M 0 0 L 1 1' } as Edge;

      expect(service.getCenteredLinkPath(edge, [])).toBe('M 0 0 L 1 1');
   });

   it('Если переданы точки маршрута, то рассчитываются позиции подписей кратности', () => {
      const points: GraphPoint[] = [
         { x: 0, y: 0 },
         { x: 30, y: 40 },
         { x: 60, y: 40 }
      ];

      expect(service.getSourceCardinalityPosition(points, 10)).toBe('6 8');
      expect(service.getTargetCardinalityPosition(points, 10)).toBe('50 40');
   });

   it('Если у подписи кратности нет сегмента маршрута, то используется нулевая позиция', () => {
      expect(service.getSourceCardinalityPosition([], 10)).toBe('0 0');
      expect(service.getTargetCardinalityPosition([{ x: 1, y: 2 }], 10)).toBe('0 0');
   });

   it('Если сегмент смещения имеет нулевую длину, то сохраняется исходная позиция', () => {
      expect(
         service.getOffsetPointPosition(
            { x: 10, y: 20 },
            { x: 10, y: 20 },
            10
         )
      ).toBe('10 20');
   });
});

function createNode(x: number, y: number, width: number, height: number): Node {
   return {
      id: `${x}:${y}`,
      position: { x, y },
      dimension: { width, height }
   } as Node;
}
