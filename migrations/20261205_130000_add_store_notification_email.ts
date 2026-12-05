import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "marketing_settings" ADD COLUMN IF NOT EXISTS "store_notification_email" varchar;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Keep the configured address if application code is rolled back.
  await db.execute(sql`SELECT 1;`)
}
