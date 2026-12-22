CREATE TABLE "group_cart" (
	"user_id" text PRIMARY KEY NOT NULL,
	"link_hash" text NOT NULL,
	"restaurant_id" text NOT NULL,
	"joined" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "group_cart_link_hash_unique" UNIQUE("link_hash")
);
--> statement-breakpoint
CREATE TABLE "group_friend" (
	"key_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"number" integer NOT NULL,
	"name" text NOT NULL,
	"diet" text NOT NULL,
	"allergens" text[] NOT NULL,
	"unlabelled_allergies" text[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_item" (
	"key_hash" text NOT NULL,
	"dish_id" text NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "group_item_key_hash_dish_id_pk" PRIMARY KEY("key_hash","dish_id")
);
--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "bill" jsonb;--> statement-breakpoint
ALTER TABLE "group_cart" ADD CONSTRAINT "group_cart_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_cart" ADD CONSTRAINT "group_cart_restaurant_id_restaurant_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_friend" ADD CONSTRAINT "group_friend_user_id_group_cart_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."group_cart"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_item" ADD CONSTRAINT "group_item_key_hash_group_friend_key_hash_fk" FOREIGN KEY ("key_hash") REFERENCES "public"."group_friend"("key_hash") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_item" ADD CONSTRAINT "group_item_dish_id_dish_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dish"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "group_friend_number_idx" ON "group_friend" USING btree ("user_id","number");