import { Dictionary } from '../relationships/dictionary.model';
import { RelationshipDetails, RelationshipTable } from '../relationships/relationship-details.model';

export interface DatabaseSchemaRelationship {
   id: number;
   name: string;
   cardinality: Dictionary;
   onDeleteOption: Dictionary | null;
   onUpdateOption: Dictionary | null;
   mainTable: RelationshipTable;
   subTable: RelationshipTable;
}

export function mapRelationshipDetailsToSchemaRelationship(
   relationship: RelationshipDetails
): DatabaseSchemaRelationship {
   return {
      id: relationship.id,
      name: relationship.name,
      cardinality: relationship.cardinality,
      onDeleteOption: relationship.onDeleteOption,
      onUpdateOption: relationship.onUpdateOption,
      mainTable: relationship.mainTable,
      subTable: relationship.subTable
   };
}
