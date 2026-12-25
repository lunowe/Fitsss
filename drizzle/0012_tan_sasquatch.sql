CREATE TABLE "challenge_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week" text NOT NULL,
	"user_id" text NOT NULL,
	"fit_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "challenge_reports" (
	"entry_id" uuid NOT NULL,
	"reporter_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_reports_entry_id_reporter_id_pk" PRIMARY KEY("entry_id","reporter_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_votes" (
	"week" text NOT NULL,
	"voter_id" text NOT NULL,
	"winner_id" uuid NOT NULL,
	"loser_id" uuid NOT NULL,
	"pair" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_votes_voter_id_pair_pk" PRIMARY KEY("voter_id","pair")
);
--> statement-breakpoint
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
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_fit_id_shared_fits_id_fk" FOREIGN KEY ("fit_id") REFERENCES "public"."shared_fits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_reports" ADD CONSTRAINT "challenge_reports_entry_id_challenge_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_reports" ADD CONSTRAINT "challenge_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_voter_id_user_id_fk" FOREIGN KEY ("voter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_winner_id_challenge_entries_id_fk" FOREIGN KEY ("winner_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_loser_id_challenge_entries_id_fk" FOREIGN KEY ("loser_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fit_votes" ADD CONSTRAINT "fit_votes_fit_id_shared_fits_id_fk" FOREIGN KEY ("fit_id") REFERENCES "public"."shared_fits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_fits" ADD CONSTRAINT "shared_fits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_entries_week_user_idx" ON "challenge_entries" USING btree ("week","user_id");--> statement-breakpoint
CREATE INDEX "challenge_entries_fit_idx" ON "challenge_entries" USING btree ("fit_id");--> statement-breakpoint
CREATE INDEX "challenge_votes_week_idx" ON "challenge_votes" USING btree ("week");--> statement-breakpoint
CREATE INDEX "challenge_votes_winner_idx" ON "challenge_votes" USING btree ("winner_id");--> statement-breakpoint
CREATE INDEX "challenge_votes_loser_idx" ON "challenge_votes" USING btree ("loser_id");--> statement-breakpoint
CREATE INDEX "shared_fits_user_idx" ON "shared_fits" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "looks_user_outfit_idx" ON "looks" USING btree ("user_id","outfit_id") WHERE "looks"."archived_at" is null and "looks"."outfit_id" is not null;--> statement-breakpoint
CREATE INDEX "outfit_events_generation_idx" ON "outfit_events" USING btree ("generation_id");--> statement-breakpoint
CREATE INDEX "outfit_events_look_idx" ON "outfit_events" USING btree ("look_id");