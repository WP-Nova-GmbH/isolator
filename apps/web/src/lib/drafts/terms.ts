import type { AssetType } from '@/lib/assets';

/**
 * The German words every German template uses, so one thing always has one name. They are the
 * terms German ISMS documents commonly use. Single words and short names only: no sentence and no
 * control title comes from DIN EN ISO/IEC 27001.
 *
 * A German template writes `de.supplier`, never the word itself. Add a term here before using it.
 */
export const de = {
  isms: 'ISMS',
  ismsLong: 'Informationssicherheits-Managementsystem',
  organization: 'Organisation',
  scope: 'Geltungsbereich',
  legalEntities: 'Rechtliche Einheiten',
  site: 'Standort',
  sites: 'Standorte',
  asset: 'Asset',
  assets: 'Assets',
  supplier: 'Lieferant',
  suppliers: 'Lieferanten',
  interfaces: 'Schnittstellen und Abhängigkeiten',
  exclusion: 'Ausschluss',
  exclusions: 'Ausschlüsse',
  reason: 'Begründung',
  units: 'Organisationseinheiten und Prozesse',
  context: 'Organisationskontext',
  internalIssues: 'Interne Themen',
  externalIssues: 'Externe Themen',
  climateChange: 'Klimawandel',
  interestedParties: 'Interessierte Parteien',
  interestedParty: 'Interessierte Partei',
  requirements: 'Anforderungen',
  customers: 'Kunden',
  staff: 'Beschäftigte',
  owners: 'Eigentümer',
  authorities: 'Behörden',
  personalData: 'personenbezogene Daten',
  legalRequirements: 'Rechtliche und vertragliche Anforderungen',
  laws: 'Gesetze und Vorschriften',
  contractualObligations: 'Vertragliche Pflichten',
  certifications: 'Zertifizierungen',
  soa: 'Erklärung zur Anwendbarkeit',
  control: 'Maßnahme',
  controls: 'Maßnahmen',
  processes: 'ISMS-Prozesse',
  owner: 'Verantwortlich',
  riskAssessment: 'Risikobeurteilung',
  riskTreatment: 'Risikobehandlung',
  documentControl: 'Dokumentenlenkung',
  incidents: 'Sicherheitsvorfälle',
  incidentManagement: 'Management von Sicherheitsvorfällen',
  nonconformities: 'Nichtkonformitäten',
  correctiveActions: 'Korrekturmaßnahmen',
  supplierManagement: 'Lieferantenmanagement',
  internalAudit: 'Internes Audit',
  managementReview: 'Managementbewertung',
  businessProcesses: 'Geschäftsprozesse',
} as const;

export const assetTypesDe: Record<AssetType, string> = {
  information: 'Informationen',
  software: 'Software',
  hardware: 'Hardware',
  service: 'Dienste',
  people: 'Personen',
  site: 'Standorte',
};
