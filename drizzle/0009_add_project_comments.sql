CREATE TABLE "project_comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"parent_id" uuid,
	"root_id" uuid,
	"author_user_id" text,
	"author_name" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_comment_body_length" CHECK (char_length("project_comment"."body") between 1 and 2000),
	CONSTRAINT "project_comment_thread_shape" CHECK (("project_comment"."parent_id" is null and "project_comment"."root_id" is null) or ("project_comment"."parent_id" is not null and "project_comment"."root_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "project_comment" ADD CONSTRAINT "project_comment_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_comment" ADD CONSTRAINT "project_comment_parent_id_project_comment_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."project_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_comment" ADD CONSTRAINT "project_comment_root_id_project_comment_id_fk" FOREIGN KEY ("root_id") REFERENCES "public"."project_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_comment" ADD CONSTRAINT "project_comment_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_comment_project_root_created_idx" ON "project_comment" USING btree ("project_id","root_id","created_at");--> statement-breakpoint
CREATE INDEX "project_comment_root_created_idx" ON "project_comment" USING btree ("root_id","created_at");