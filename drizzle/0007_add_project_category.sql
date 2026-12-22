CREATE TABLE "project_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "project_category" ADD CONSTRAINT "project_category_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_category_name_key_uidx" ON "project_category" USING btree ("name_key");--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_category_id_project_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."project_category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
INSERT INTO "project_category" ("name", "name_key") VALUES ('S31', 's31') ON CONFLICT ("name_key") DO NOTHING;--> statement-breakpoint
UPDATE "project" SET "category_id" = (SELECT "id" FROM "project_category" WHERE "name_key" = 's31') WHERE "category_id" IS NULL;