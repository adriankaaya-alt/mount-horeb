import { sql } from 'drizzle-orm';
import type { Response } from 'express';
import { db } from '../db/index.ts';
import { cashHandovers, expenses, patients } from '../db/schema.ts';

export function formatTSh(amount: number): string {
  return `TSh ${Math.round(amount).toLocaleString('en-US')}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parseNumeric(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function sendError(res: Response, status: number, message: string, err?: unknown) {
  if (err) {
    console.error(`[API ${status}] ${message}:`, err);
  }
  res.status(status).json({ error: message });
}

/**
 * Generates the next sequential Mount Horeb file number (MH-0001 ... expandable beyond MH-0300).
 * Always run inside a transaction when inserting a new patient to prevent races.
 */
export async function generateNextFileNumber(): Promise<string> {
  const res = await db
    .select({
      maxNum: sql<number>`COALESCE(MAX(CASE WHEN ${patients.fileNumber} ~ '^MH-[0-9]+$' THEN CAST(SUBSTRING(${patients.fileNumber} FROM 4) AS INTEGER) ELSE 0 END), 0)::int`,
    })
    .from(patients);
  const next = (res[0]?.maxNum ?? 0) + 1;
  return `MH-${String(next).padStart(4, '0')}`;
}

export async function generateNextCashHandoverNumber(): Promise<string> {
  const res = await db
    .select({
      maxNum: sql<number>`COALESCE(MAX(CASE WHEN ${cashHandovers.recordNumber} ~ '^CH-[0-9]+$' THEN CAST(SUBSTRING(${cashHandovers.recordNumber} FROM 4) AS INTEGER) ELSE 0 END), 0)::int`,
    })
    .from(cashHandovers);
  const next = (res[0]?.maxNum ?? 0) + 1;
  return `CH-${String(next).padStart(4, '0')}`;
}

export async function generateNextExpenseNumber(): Promise<string> {
  const res = await db
    .select({
      maxNum: sql<number>`COALESCE(MAX(CASE WHEN ${expenses.recordNumber} ~ '^EX-[0-9]+$' THEN CAST(SUBSTRING(${expenses.recordNumber} FROM 4) AS INTEGER) ELSE 0 END), 0)::int`,
    })
    .from(expenses);
  const next = (res[0]?.maxNum ?? 0) + 1;
  return `EX-${String(next).padStart(4, '0')}`;
}

/**
 * Given a starting month like "2026-01", returns the 3 YYYY-MM prefixes and [startDate, endDate] inclusive bounds.
 */
export function getQuarterRange(startMonth: string): {
  months: string[];
  startDate: string;
  endDate: string;
} {
  const match = /^(\d{4})-(\d{2})$/.exec(startMonth);
  const now = new Date();
  const baseYear = match ? Number(match[1]) : now.getUTCFullYear();
  const baseMonth = match ? Math.min(12, Math.max(1, Number(match[2]))) : 1;

  const months: string[] = [];
  for (let i = 0; i < 3; i++) {
    const d = new Date(Date.UTC(baseYear, baseMonth - 1 + i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    months.push(`${y}-${m}`);
  }
  const endD = new Date(Date.UTC(baseYear, baseMonth - 1 + 3, 0));
  const endDate = `${endD.getUTCFullYear()}-${String(endD.getUTCMonth() + 1).padStart(2, '0')}-${String(endD.getUTCDate()).padStart(2, '0')}`;
  return {
    months,
    startDate: `${months[0]}-01`,
    endDate,
  };
}
