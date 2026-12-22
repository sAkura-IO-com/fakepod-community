ALTER TABLE "project" RENAME COLUMN "description" TO "readme";--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "summary" text DEFAULT '' NOT NULL;
