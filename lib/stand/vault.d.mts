export const sessionCodePattern: RegExp;
export function prepareVault(directory: string, projectRoot: string): string;
export function unlockVault(directory: string, password: string): Buffer;
export function saveRecord(directory: string, key: Buffer, code: string, record: unknown): void;
export function readRecord(directory: string, key: Buffer, code: string): { expiresAt: string };
export function deleteRecord(directory: string, code: string): void;
export function pruneRecords(directory: string, key: Buffer, now?: number): number;
