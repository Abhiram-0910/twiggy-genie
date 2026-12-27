CREATE TABLE "delivery_feedback" (
	"order_id" text PRIMARY KEY NOT NULL,
	"restaurant_id" text NOT NULL,
	"dishes" integer NOT NULL,
	"dishes_right" integer NOT NULL,
	"requests" integer NOT NULL,
	"requests_kept" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_case" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"user_id" text NOT NULL,
	"report_key" text NOT NULL,
	"report" jsonb NOT NULL,
	"decision" jsonb NOT NULL,
	"facts" jsonb NOT NULL,
	"refunded" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"disagreed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "delivery_feedback" ADD CONSTRAINT "delivery_feedback_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_feedback" ADD CONSTRAINT "delivery_feedback_restaurant_id_restaurant_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_case" ADD CONSTRAINT "order_case_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_case" ADD CONSTRAINT "order_case_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_feedback_restaurant_idx" ON "delivery_feedback" USING btree ("restaurant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "order_case_report_idx" ON "order_case" USING btree ("order_id","report_key");--> statement-breakpoint
CREATE INDEX "order_case_user_time_idx" ON "order_case" USING btree ("user_id","created_at");