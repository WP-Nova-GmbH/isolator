CREATE TYPE "public"."scan_source" AS ENUM('server', 'repository');--> statement-breakpoint
CREATE TABLE "asset_repositories" (
	"organization_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"installation_id" bigint NOT NULL,
	"repository_id" bigint NOT NULL,
	"full_name" text NOT NULL,
	"linked_by" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scan_requested_at" timestamp with time zone,
	CONSTRAINT "asset_repositories_organization_id_asset_id_pk" PRIMARY KEY("organization_id","asset_id")
);
--> statement-breakpoint
CREATE TABLE "github_installations" (
	"organization_id" uuid NOT NULL,
	"installation_id" bigint NOT NULL,
	"account" text NOT NULL,
	"account_type" text NOT NULL,
	"connected_by" uuid NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_installations_organization_id_installation_id_pk" PRIMARY KEY("organization_id","installation_id")
);
--> statement-breakpoint
ALTER TABLE "scans" ADD COLUMN "source" "scan_source" DEFAULT 'server' NOT NULL;--> statement-breakpoint
ALTER TABLE "asset_repositories" ADD CONSTRAINT "asset_repositories_asset_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_repositories" ADD CONSTRAINT "asset_repositories_installation_fk" FOREIGN KEY ("organization_id","installation_id") REFERENCES "public"."github_installations"("organization_id","installation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_repositories" ADD CONSTRAINT "asset_repositories_linked_by_fk" FOREIGN KEY ("organization_id","linked_by") REFERENCES "public"."members"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_installations" ADD CONSTRAINT "github_installations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_installations" ADD CONSTRAINT "github_installations_connected_by_fk" FOREIGN KEY ("organization_id","connected_by") REFERENCES "public"."members"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- As in 0003: checked at commit, so deleting an Organization can remove these rows in any order.
ALTER TABLE "asset_repositories" ALTER CONSTRAINT "asset_repositories_linked_by_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "github_installations" ALTER CONSTRAINT "github_installations_connected_by_fk" DEFERRABLE INITIALLY DEFERRED;
