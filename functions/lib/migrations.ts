const MIGRATION_NAME = /^(\d{4})_[a-z0-9_]+(?:_contract_[a-z0-9_]+)?\.sql$/;
const CONTRACT_NAME = /^\d{4}_contract_[a-z0-9_]+\.sql$/;
const FORBIDDEN_EXPAND = [
  /\bDROP\s+TABLE\b/i,
  /\bDROP\s+COLUMN\b/i,
  /\bDROP\s+INDEX\b/i,
  /\bALTER\s+TABLE\b[\s\S]*\bRENAME\b/i,
];

export interface MigrationFile {
  name: string;
  sql: string;
}

export function isContractMigration(name: string): boolean {
  return CONTRACT_NAME.test(name);
}

export function validateMigrationSequence(files: readonly MigrationFile[]): string[] {
  const errors: string[] = [];
  const names = files.map((file) => file.name).sort();

  names.forEach((name, index) => {
    const match = MIGRATION_NAME.exec(name);
    if (!match) {
      errors.push(`${name}: filename must match NNNN_description.sql`);
      return;
    }
    const expected = String(index + 1).padStart(4, '0');
    if (match[1] !== expected) {
      errors.push(`${name}: expected sequence ${expected}`);
    }
  });

  for (const file of files) {
    if (isContractMigration(file.name)) {
      continue;
    }
    for (const pattern of FORBIDDEN_EXPAND) {
      if (pattern.test(file.sql)) {
        errors.push(`${file.name}: expand migrations must not contract schema (${pattern})`);
      }
    }
  }

  return errors;
}
