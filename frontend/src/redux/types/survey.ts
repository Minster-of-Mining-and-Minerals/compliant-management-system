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
