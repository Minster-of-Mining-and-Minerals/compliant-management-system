import type { SurveyDefinition } from "@/redux/types/survey";

export interface FormTemplate {
  id: string;
  name: string;
  description: string;
  audience: "internal" | "external";
  definition: SurveyDefinition;
}

const DEFAULT_SCALE = {
  min: 1,
  max: 5,
  satisfiedFrom: 4,
  labels: {
    1: { en: "Very dissatisfied", am: "በጣም አልረካሁም" },
    2: { en: "Dissatisfied", am: "አልረካሁም" },
    3: { en: "Neutral", am: "መካከለኛ" },
    4: { en: "Satisfied", am: "ረክቻለሁ" },
    5: { en: "Very satisfied", am: "በጣም ረክቻለሁ" },
  },
};

export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: "blank",
    name: "Blank Form",
    description: "Start from scratch with a single section.",
    audience: "external",
    definition: {
      schemaVersion: 2,
      scale: DEFAULT_SCALE,
      sections: [
        {
          key: "section_1",
          title: { en: "General Information", am: "አጠቃላይ መረጃ" },
          questions: [
            { key: "full_name", type: "short_text", required: false, width: "100", label: { en: "Full name", am: "ሙሉ ስም" } },
          ],
        },
      ],
    },
  },
  {
    id: "mining_inspection",
    name: "Mining Inspection Report",
    description: "Field inspection with repeating mining sites, GPS coordinates, and inspector signature.",
    audience: "internal",
    definition: {
      schemaVersion: 2,
      scale: DEFAULT_SCALE,
      sections: [
        {
          key: "inspector_info",
          title: { en: "Inspector & Mission Details", am: "የተቆጣጣሪ መረጃ" },
          questions: [
            { key: "inspector_name", type: "short_text", required: true, width: "50", label: { en: "Lead inspector name", am: "የተቆጣጣሪ ስም" } },
            { key: "inspection_date", type: "date", required: true, width: "50", label: { en: "Inspection date", am: "የፍተሻ ቀን" } },
            { key: "site_gps", type: "gps", required: false, width: "100", label: { en: "Primary site GPS coordinates", am: "የቦታው GPS መገኛ" } },
          ],
        },
        {
          key: "inspected_sites",
          title: { en: "Inspected Mining Sites", am: "የተፈተሹ የማዕድን ቦታዎች" },
          questions: [
            {
              key: "sites",
              type: "repeater",
              required: true,
              minRecords: 1,
              maxRecords: 20,
              defaultRecords: 1,
              width: "100",
              label: { en: "Inspected mining sites", am: "የተፈተሹ ቦታዎች" },
              children: [
                { key: "company_name", type: "short_text", required: true, width: "50", label: { en: "Company name", am: "የድርጅቱ ስም" } },
                { key: "license_no", type: "short_text", required: true, width: "50", label: { en: "License number", am: "የፈቃድ ቁጥር" } },
                { key: "mineral_type", type: "short_text", required: true, width: "50", label: { en: "Mineral type", am: "የማዕድን ዓይነት" } },
                { key: "findings", type: "long_text", required: false, width: "100", label: { en: "Findings", am: "ግኝቶች" } },
              ],
            },
            { key: "inspector_signature", type: "signature", required: true, width: "100", label: { en: "Inspector signature", am: "የተቆጣጣሪ ፊርማ" } },
          ],
        },
      ],
    },
  },
  {
    id: "incident_report",
    name: "Incident Report",
    description: "Report safety, environmental, or operational incidents with date, severity, and attachments.",
    audience: "internal",
    definition: {
      schemaVersion: 2,
      scale: DEFAULT_SCALE,
      sections: [
        {
          key: "incident_details",
          title: { en: "Incident Details", am: "የአደጋ/ክስተት ዝርዝር" },
          questions: [
            { key: "incident_date", type: "datetime", required: true, width: "50", label: { en: "Date & time of incident", am: "ክስተቱ የተፈጸመበት ቀንና ሰዓት" } },
            {
              key: "severity",
              type: "dropdown",
              required: true,
              width: "50",
              label: { en: "Severity level", am: "የክብደት ደረጃ" },
              options: [
                { value: "low", label: { en: "Low", am: "ዝቅተኛ" } },
                { value: "medium", label: { en: "Medium", am: "መካከለኛ" } },
                { value: "high", label: { en: "High", am: "ከፍተኛ" } },
                { value: "critical", label: { en: "Critical", am: "አስቸኳይ" } },
              ],
            },
            { key: "description", type: "long_text", required: true, width: "100", label: { en: "Incident description", am: "የክስተቱ መግለጫ" } },
            { key: "evidence", type: "file_upload", required: false, width: "100", label: { en: "Supporting attachments", am: "ደጋፊ ሰነዶች" } },
          ],
        },
      ],
    },
  },
  {
    id: "service_request",
    name: "Service Request Form",
    description: "Public service intake form with contact info, department selection, and request details.",
    audience: "external",
    definition: {
      schemaVersion: 2,
      scale: DEFAULT_SCALE,
      sections: [
        {
          key: "applicant",
          title: { en: "Applicant & Request", am: "የአመልካች መረጃ" },
          questions: [
            { key: "applicant_name", type: "short_text", required: true, width: "50", label: { en: "Full name", am: "ሙሉ ስም" } },
            { key: "applicant_email", type: "email", required: true, width: "50", label: { en: "Email address", am: "ኢሜይል" } },
            { key: "applicant_phone", type: "phone", required: true, width: "50", label: { en: "Phone number", am: "ስልክ ቁጥር" } },
            { key: "request_details", type: "long_text", required: true, width: "100", label: { en: "Request details", am: "የጥያቄው ዝርዝር" } },
          ],
        },
      ],
    },
  },
];
