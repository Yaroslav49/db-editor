export interface SaveTableAttributeRequest {
   name: string;
   typeId: number;
   isPk: boolean;
   nullable: boolean;
   unique: boolean;
}
