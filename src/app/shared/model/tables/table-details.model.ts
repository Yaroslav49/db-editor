import { TableAttribute } from "./table-attribute.model";

export interface TableDetails {
   id: number;
   name: string;
   attributes: TableAttribute[];
}
