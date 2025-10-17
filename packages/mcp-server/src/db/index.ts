/**
 * WorkflowDatabase class - SQLite database wrapper for workflow-mcp
 *
 * Features:
 * - Generic query methods with type safety
 * - Transaction support
 * - Foreign key enforcement
 * - Migration tracking
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface QueryOptions {
  /**
   * If true, returns only the first result
   */
  single?: boolean;
}

export class WorkflowDatabase {
  private db: Database.Database;
  private dbPath: string;

  /**
   * Create a new WorkflowDatabase instance
   *
   * @param dbPath - Path to database file, or ':memory:' for in-memory database
   */
  constructor(dbPath: string = ':memory:') {
    this.dbPath = dbPath;
    this.db = new Database(dbPath);

    // Enable foreign key constraints (critical for data integrity)
    this.db.pragma('foreign_keys = ON');

    // Performance optimizations
    this.db.pragma('journal_mode = WAL'); // Write-Ahead Logging for better concurrency
    this.db.pragma('synchronous = NORMAL'); // Balance safety and performance
  }

  /**
   * Initialize the database schema
   * Reads schema.sql and executes all CREATE TABLE and INDEX statements
   */
  initialize(): void {
    const schemaPath = join(__dirname, 'schema.sql');
    const schema = readFileSync(schemaPath, 'utf-8');
    this.db.exec(schema);
  }

  /**
   * Get the current database version from migrations table
   *
   * @returns Current version number, or 0 if migrations table doesn't exist
   */
  getVersion(): number {
    try {
      const result = this.db
        .prepare('SELECT MAX(version) as version FROM migrations')
        .get() as { version: number | null };
      return result?.version ?? 0;
    } catch {
      // migrations table doesn't exist yet
      return 0;
    }
  }

  /**
   * Execute a SELECT query and return all results
   *
   * @param sql - SQL query string
   * @param params - Query parameters (use ? placeholders in SQL)
   * @returns Array of results typed as T
   *
   * @example
   * ```typescript
   * const plans = db.query<Plan>('SELECT * FROM plans WHERE milestone = ?', ['M1']);
   * ```
   */
  query<T = unknown>(sql: string, params: unknown[] = []): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  /**
   * Execute a SELECT query and return only the first result
   *
   * @param sql - SQL query string
   * @param params - Query parameters (use ? placeholders in SQL)
   * @returns First result typed as T, or undefined if no results
   *
   * @example
   * ```typescript
   * const plan = db.get<Plan>('SELECT * FROM plans WHERE id = ?', ['M1-001']);
   * ```
   */
  get<T = unknown>(sql: string, params: unknown[] = []): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  /**
   * Execute an INSERT, UPDATE, or DELETE statement
   *
   * @param sql - SQL statement string
   * @param params - Statement parameters (use ? placeholders in SQL)
   * @returns RunResult with changes count and lastInsertRowid
   *
   * @example
   * ```typescript
   * const result = db.exec(
   *   'INSERT INTO plans (id, title, milestone) VALUES (?, ?, ?)',
   *   ['M1-001', 'Setup', 'M1']
   * );
   * console.log(`Inserted ${result.changes} rows`);
   * ```
   */
  exec(sql: string, params: unknown[] = []): Database.RunResult {
    return this.db.prepare(sql).run(...params);
  }

  /**
   * Execute multiple statements in a transaction
   * If any statement fails, the entire transaction is rolled back
   *
   * @param fn - Function containing database operations
   * @returns The return value of fn
   *
   * @example
   * ```typescript
   * db.transaction(() => {
   *   db.exec('INSERT INTO plans (...) VALUES (...)', [...]);
   *   db.exec('INSERT INTO tasks (...) VALUES (...)', [...]);
   * });
   * ```
   */
  transaction<T>(fn: () => T): T {
    const txn = this.db.transaction(fn);
    return txn();
  }

  /**
   * Check if foreign keys are enabled
   *
   * @returns true if foreign keys are ON
   */
  isForeignKeysEnabled(): boolean {
    const result = this.db.pragma('foreign_keys', { simple: true }) as number;
    return result === 1;
  }

  /**
   * Get database statistics
   *
   * @returns Object containing table row counts
   */
  getStats(): Record<string, number> {
    const tables = [
      'mvps',
      'milestones',
      'milestone_functionalities',
      'plans',
      'tasks',
      'task_dependencies',
      'adrs',
      'adr_impacts',
      'migrations',
    ];

    const stats: Record<string, number> = {};
    for (const table of tables) {
      const result = this.db
        .prepare(`SELECT COUNT(*) as count FROM ${table}`)
        .get() as { count: number };
      stats[table] = result.count;
    }
    return stats;
  }

  /**
   * Close the database connection
   * Should be called when done using the database
   */
  close(): void {
    this.db.close();
  }

  /**
   * Get the database path
   */
  getPath(): string {
    return this.dbPath;
  }

  /**
   * Check if database is in memory
   */
  isInMemory(): boolean {
    return this.dbPath === ':memory:';
  }
}

/**
 * Create and initialize a new database instance
 *
 * @param dbPath - Path to database file, or ':memory:' for in-memory database
 * @returns Initialized WorkflowDatabase instance
 */
export function createDatabase(dbPath: string = ':memory:'): WorkflowDatabase {
  const db = new WorkflowDatabase(dbPath);
  db.initialize();
  return db;
}
