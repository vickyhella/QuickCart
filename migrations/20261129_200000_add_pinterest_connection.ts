import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "marketing_settings" ADD COLUMN IF NOT EXISTS "pinterest_connection" jsonb;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Preserve the encrypted connection so rolling back code does not disconnect Pinterest.
  await db.execute(sql`SELECT 1;`)
}
