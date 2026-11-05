CREATE TYPE "public"."finding_status" AS ENUM('passed', 'failed', 'not_run');--> statement-breakpoint
CREATE TABLE "findings" (
	"organization_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"check_id" text NOT NULL,
	"status" "finding_status" NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"failing_since" timestamp with time zone,
	"changed_at" timestamp with time zone NOT NULL,
	"scan_id" uuid NOT NULL,
	CONSTRAINT "findings_organization_id_asset_id_check_id_pk" PRIMARY KEY("organization_id","asset_id","check_id")
);
--> statement-breakpoint
CREATE TABLE "scan_tokens" (
	"organization_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scan_tokens_organization_id_asset_id_pk" PRIMARY KEY("organization_id","asset_id"),
	CONSTRAINT "scan_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"os" text,
	"package_count" integer DEFAULT 0 NOT NULL,
	"facts" jsonb,
	"results" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_scan_id_scans_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."scans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_asset_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_tokens" ADD CONSTRAINT "scan_tokens_asset_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_tokens" ADD CONSTRAINT "scan_tokens_creator_fk" FOREIGN KEY ("organization_id","created_by") REFERENCES "public"."members"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scans" ADD CONSTRAINT "scans_asset_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scans_asset_idx" ON "scans" USING btree ("asset_id","received_at");--> statement-breakpoint
-- As in 0003: checked at commit, so deleting an Organization can remove these rows in any order.
ALTER TABLE "scan_tokens" ALTER CONSTRAINT "scan_tokens_creator_fk" DEFERRABLE INITIALLY DEFERRED;
