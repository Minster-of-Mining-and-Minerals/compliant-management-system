/** Satisfaction survey types (mirror backend/services/survey and the seeder's definition shape). */

export interface Bilingual {
  am: string;
  en: string;
}

export interface SurveyScale {
  min: number;
  max: number;
  labels: Record<string, Bilingual>;
  satisfiedFrom?: number;
}

export interface SurveyChoiceOption {
  value: string;
  label: Bilingual;
}

interface QuestionBase {
  key: string;
  required?: boolean;
  label: Bilingual;
}

export interface SingleChoiceQuestion extends QuestionBase {
  type: "single_choice";
  options: SurveyChoiceOption[];
}

export interface DepartmentPickerQuestion extends QuestionBase {
  type: "department_picker";
}

export interface RatingQuestion extends QuestionBase {
  type: "rating";
  /** Short name, e.g. "Speed of service"; `label` is the full statement */
  short?: Bilingual;
}

export interface DepartmentRatingQuestion extends QuestionBase {
  type: "department_rating";
  allowNotUsed?: boolean;
  items: { key: string; label: Bilingual }[];
}

export interface TextQuestion extends QuestionBase {
  type: "text";
  maxLength?: number;
}

export type SurveyQuestion =
  | SingleChoiceQuestion
  | DepartmentPickerQuestion
  | RatingQuestion
  | DepartmentRatingQuestion
  | TextQuestion;

export interface SurveySection {
  key: string;
  title: Bilingual;
  questions: SurveyQuestion[];
}

export interface SurveyDefinition {
  scale: SurveyScale;
  sections: SurveySection[];
}

export interface SurveyMeta {
  code: string;
  title: string;
  title_am: string | null;
  description: string | null;
  description_am: string | null;
}

export interface PublicSurveyData {
  survey: SurveyMeta;
  round: { round_id: string; name: string };
  definition: SurveyDefinition;
  /** Set when the survey was opened from a service-desk QR code */
  department: { sector_node_id: string; name: string; name_am: string | null } | null;
}

/** Answers keyed by question key (department ratings: { itemKey: 1–5 | "not_used" }) */
export type SurveyAnswers = Record<string, string | number | Record<string, number | "not_used">>;

export interface MySurveyRound {
  round_id: string;
  name: string;
  closes_at: string | null;
  survey: SurveyMeta;
  has_responded: boolean;
}

export interface StaffSurveyData {
  survey: SurveyMeta;
  round: { round_id: string; name: string; closes_at: string | null };
  definition: SurveyDefinition;
  has_responded: boolean;
}

export interface SubmitPublicSurveyPayload {
  code: string;
  round_id: string;
  answers: SurveyAnswers;
  qr?: string | null;
  altcha: string;
}

/* ---------------- Management & results ---------------- */

export type RoundStatus = "draft" | "open" | "closed";

export interface SurveyRoundSummary {
  round_id: string;
  name: string;
  status: RoundStatus;
  opens_at: string | null;
  closes_at: string | null;
  created_at: string;
  responses: number;
  /** Internal surveys only */
  participants?: number;
  eligible_staff?: number;
}

export interface SurveyListItem {
  survey_id: string;
  code: string;
  audience: "internal" | "external";
  title: string;
  title_am: string | null;
  is_active: boolean;
  latest_version: number;
  rounds: SurveyRoundSummary[];
}

export interface SurveyQrCode {
  qr_code_id: string;
  code: string;
  is_active: boolean;
  department: { sector_node_id: string; name: string; name_am: string | null } | null;
}

export interface StatementResult {
  key: string;
  short: Bilingual | null;
  label: Bilingual;
  n: number;
  counts: number[];
  percents: number[];
  average: number | null;
  index: number | null;
  change?: number | null;
}

/** A group in a breakdown; hidden groups carry no numbers */
export interface ResultGroup {
  n: number | null;
  index: number | null;
  average: number | null;
  hidden: boolean;
  hiddenReason: "small_group" | "protects_another_group" | null;
}

export interface SurveyResults {
  survey: { survey_id: string; code: string; audience: "internal" | "external"; title: string; title_am: string | null };
  round: { round_id: string; name: string; status: RoundStatus };
  compare_round: { round_id: string; name: string } | null;
  scale: SurveyScale;
  questions: {
    choice: { key: string; label: Bilingual }[];
    text: { key: string; label: Bilingual }[];
  };
  responseCount: number;
  channels: Record<string, number>;
  suppressed: boolean;
  minGroupSize: number;
  overall: { index: number | null; average: number | null; change?: number | null } | null;
  statements: StatementResult[];
  departmentRatings: {
    questionKey: string;
    label: Bilingual;
    items: (ResultGroup & { key: string; label: Bilingual })[];
  }[];
  byDepartment: (ResultGroup & { sectorNodeId: string | null; name?: string | null; name_am?: string | null })[];
  breakdown: {
    questionKey: string;
    label: Bilingual;
    groups: (ResultGroup & { value: string | null; label: Bilingual })[];
  } | null;
}

export interface SurveyTextAnswer {
  text: string;
  period: string;
  department: { name: string; name_am: string | null } | null;
}
