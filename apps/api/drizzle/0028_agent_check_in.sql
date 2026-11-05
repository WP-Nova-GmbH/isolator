ALTER TABLE "scan_tokens" ADD COLUMN "agent_version" text;--> statement-breakpoint
ALTER TABLE "scan_tokens" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scan_tokens" ADD COLUMN "scan_requested_at" timestamp with time zone;