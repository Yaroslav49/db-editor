import { DatabaseSchemaRelationship } from './database-schema-relationship.model';
import { Scheme } from '../schemes/scheme.model';
import { TableDetails } from '../tables/table-details.model';

export interface DatabaseSchemaDetails {
   scheme: Scheme;
   tables: TableDetails[];
   relationships: DatabaseSchemaRelationship[];
}
