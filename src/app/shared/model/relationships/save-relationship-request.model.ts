export interface RelationshipAttributeIdsRequest {
   main: number[];
   slaves: number[];
}

export interface SaveRelationshipRequest {
   name: string;
   mainTableId: number;
   subTableId: number;
   cardinalityId: number;
   onDeleteOptionId: number;
   onUpdateOptionId: number;
   attributes: RelationshipAttributeIdsRequest;
}
