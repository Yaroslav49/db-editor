export interface SaveTableAttributeRequest {
   name: string;
   typeId: number;
   isPk: boolean;
   nullable: boolean;
   unique: boolean;
   size: number;
}

export interface SaveTableAttributeBatchRequest extends SaveTableAttributeRequest {
   id: number;
}
