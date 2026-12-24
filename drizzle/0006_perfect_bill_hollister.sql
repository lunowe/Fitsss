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
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_fit_id_shared_fits_id_fk" FOREIGN KEY ("fit_id") REFERENCES "public"."shared_fits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_reports" ADD CONSTRAINT "challenge_reports_entry_id_challenge_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_reports" ADD CONSTRAINT "challenge_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_voter_id_user_id_fk" FOREIGN KEY ("voter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_winner_id_challenge_entries_id_fk" FOREIGN KEY ("winner_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_loser_id_challenge_entries_id_fk" FOREIGN KEY ("loser_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_entries_week_user_idx" ON "challenge_entries" USING btree ("week","user_id");--> statement-breakpoint
CREATE INDEX "challenge_entries_fit_idx" ON "challenge_entries" USING btree ("fit_id");--> statement-breakpoint
CREATE INDEX "challenge_votes_week_idx" ON "challenge_votes" USING btree ("week");--> statement-breakpoint
CREATE INDEX "challenge_votes_winner_idx" ON "challenge_votes" USING btree ("winner_id");--> statement-breakpoint
CREATE INDEX "challenge_votes_loser_idx" ON "challenge_votes" USING btree ("loser_id");