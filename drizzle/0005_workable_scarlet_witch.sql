CREATE TABLE "fit_votes" (
	"fit_id" text NOT NULL,
	"voter_id" text NOT NULL,
	"vote" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fit_votes_fit_id_voter_id_pk" PRIMARY KEY("fit_id","voter_id")
);
--> statement-breakpoint
CREATE TABLE "shared_fits" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"pieces" jsonb NOT NULL,
	"backdrop" text NOT NULL,
	"score" integer NOT NULL,
	"byline" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "usage_counters" (
	"scope" text NOT NULL,
	"kind" text NOT NULL,
	"day" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_counters_scope_kind_day_pk" PRIMARY KEY("scope","kind","day")
);
--> statement-breakpoint
ALTER TABLE "inspos" ADD COLUMN "analysis_error" text;--> statement-breakpoint
ALTER TABLE "inspos" ADD COLUMN "analysis_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "looks" ADD COLUMN "outfit_id" text;--> statement-breakpoint
ALTER TABLE "taste_notes" ADD COLUMN "refresh_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fit_votes" ADD CONSTRAINT "fit_votes_fit_id_shared_fits_id_fk" FOREIGN KEY ("fit_id") REFERENCES "public"."shared_fits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_fits" ADD CONSTRAINT "shared_fits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_fits_user_idx" ON "shared_fits" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "looks_user_outfit_idx" ON "looks" USING btree ("user_id","outfit_id") WHERE "looks"."archived_at" is null and "looks"."outfit_id" is not null;--> statement-breakpoint
CREATE INDEX "outfit_events_generation_idx" ON "outfit_events" USING btree ("generation_id");--> statement-breakpoint
CREATE INDEX "outfit_events_look_idx" ON "outfit_events" USING btree ("look_id");