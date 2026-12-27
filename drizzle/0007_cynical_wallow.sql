ALTER TABLE "cart_item" ADD COLUMN "requests" jsonb;--> statement-breakpoint
ALTER TABLE "group_item" ADD COLUMN "requests" jsonb;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "kitchen" jsonb;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "kitchen_link" text;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_kitchen_link_unique" UNIQUE("kitchen_link");