export interface TableAttribute {
   id: number;
   name: string;
   typeId: number;
   isPk: boolean;
   nullable: boolean;
   unique: boolean;
   size: number;
}
