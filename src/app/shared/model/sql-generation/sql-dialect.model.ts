export type SqlDialect = 'postgresql' | 'tsql' | 'mysql';

export interface SqlDialectOption {
   value: SqlDialect;
   label: string;
}

export const SQL_DIALECT_OPTIONS: readonly SqlDialectOption[] = [
   { value: 'postgresql', label: 'PostgreSQL' },
   { value: 'tsql', label: 'Transact-SQL' },
   { value: 'mysql', label: 'MySQL' },
];
