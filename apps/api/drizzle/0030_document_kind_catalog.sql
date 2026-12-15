-- The Document kind catalog. Two kinds are renamed in place, so every Document, version,
-- Confirmation and Evidence link keeps its kind. Audit trail entries keep the old id; the web app
-- reads it as the kind it became. The enum is never dropped and recreated.
ALTER TYPE "public"."document_kind" RENAME VALUE 'risk_methodology' TO 'risk_assessment_methodology';--> statement-breakpoint
ALTER TYPE "public"."document_kind" RENAME VALUE 'internal_audit' TO 'internal_audit_report';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'organization_context';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'process_overview';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'information_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'risks_and_opportunities';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'risk_treatment_methodology';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'risk_register';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'risk_treatment_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'statement_of_applicability';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'change_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'resource_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'communication_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'document_control';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'risk_assessment_results';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'risk_treatment_results';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'monitoring_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'performance_report';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'audit_programme';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'corrective_actions';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'improvement_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'asset_inventory';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'supplier_register';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'incident_register';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'evidence_register';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'access_control_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'identity_management_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'information_classification_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'information_transfer_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'acceptable_use_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'supplier_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'cloud_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'incident_response_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'business_continuity_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'disaster_recovery_plan';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'data_protection_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'threat_intelligence_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'personnel_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'onboarding_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'offboarding_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'remote_work_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'security_awareness_programme';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'physical_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'clear_desk_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'equipment_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'secure_disposal_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'endpoint_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'password_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'malware_protection_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'vulnerability_management_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'configuration_management_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'data_deletion_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'data_leakage_prevention_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'backup_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'logging_and_monitoring_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'network_security_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'cryptography_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'secure_development_policy';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'change_management_procedure';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'security_testing_procedure';