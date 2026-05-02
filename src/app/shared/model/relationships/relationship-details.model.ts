import { Dictionary } from "./dictionary.model";
import { RelationshipAttribute } from "./relationship-attribute.model";

export interface RelationshipTable {
   id: number;
   name: string;
}

export interface RelationshipAttributes {
   main: RelationshipAttribute[];
   slaves: RelationshipAttribute[];
}

export interface RelationshipDetails {
   id: number;
   name: string;
   cardinality: Dictionary;
   onDeleteOption: Dictionary | null;
   onUpdateOption: Dictionary | null;
   mainTable: RelationshipTable;
   subTable: RelationshipTable;
   attributes: RelationshipAttributes;
}
