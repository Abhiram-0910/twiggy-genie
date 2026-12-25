CREATE TABLE "sent_mail" (
	"id" text PRIMARY KEY NOT NULL,
	"to_hash" text NOT NULL,
	"made_from" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "sent_mail_created_idx" ON "sent_mail" USING btree ("created_at");