/** Satisfaction survey & dynamic form generator types (backward-compatible with v1). */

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

export type FieldWidth = "25" | "33" | "50" | "66" | "75" | "100";

export interface FieldValidationRules {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  integerOnly?: boolean;
  decimals?: number;
  pattern?: string;
  minDate?: string;
  maxDate?: string;
  futureOnly?: boolean;
  pastOnly?: boolean;
  minSelected?: number;
  maxSelected?: number;
  minFiles?: number;
  maxFiles?: number;
}

export type LogicOperator =
  | "equals"
  | "not_equals"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "is_empty"
  | "is_not_empty"
  | "between"
  | "is_selected"
  | "is_not_selected"
  | "matches_any"
  | "matches_all";

export interface ConditionNode {
  combinator?: "AND" | "OR";
  conditions?: ConditionNode[];
  field?: string;
  operator?: LogicOperator;
  value?: unknown;
}

export interface LogicAction {
  type:
    | "show_field"
    | "hide_field"
    | "show_section"
    | "hide_section"
    | "make_required"
    | "make_optional"
    | "enable_field"
    | "disable_field"
    | "set_value"
    | "skip_to_section"
    | "end_form";
  target?: string;
  value?: unknown;
}

export interface LogicRule {
  id: string;
  name?: string;
  enabled?: boolean;
  when: ConditionNode;
  then: LogicAction[];
  else?: LogicAction[];
}

export interface CrossFieldRule {
  id: string;
  targetField: string;
  operator: "gt" | "gte" | "lt" | "lte" | "eq" | "neq" | "after_date" | "before_date";
  sourceField: string;
  message?: Bilingual;
}

export interface DataSourceConfig {
  type: "manual" | "sectors" | "departments" | "complaint_categories";
  dependsOn?: string;
}

export interface CalculationConfig {
  formula: string;
  unit?: string;
}

export interface QuestionBase {
  key: string;
  required?: boolean;
  label: Bilingual;
  description?: Bilingual;
  placeholder?: Bilingual;
  helpText?: Bilingual;
  defaultValue?: unknown;
  readOnly?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  width?: FieldWidth;
  cssClass?: string;
  includeInAnalytics?: boolean;
  includeInExport?: boolean;
  sensitive?: boolean;
  validation?: FieldValidationRules;
  validationMessages?: Record<string, Bilingual>;
  dataSource?: DataSourceConfig | null;
  calculation?: CalculationConfig | null;
}

/* ---------------- Existing v1 Question Types ---------------- */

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
  inIndex?: boolean;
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

/* ---------------- Extended Dynamic Field Types ---------------- */

export interface BasicInputQuestion extends QuestionBase {
  type:
    | "short_text"
    | "long_text"
    | "number"
    | "decimal"
    | "email"
    | "phone"
    | "url"
    | "password"
    | "yes_no"
    | "checkbox";
  maxLength?: number;
}

export interface SelectionQuestion extends QuestionBase {
  type: "multiple_choice" | "dropdown" | "searchable_dropdown" | "multi_select" | "ranking";
  options: SurveyChoiceOption[];
}

export interface DateTimeQuestion extends QuestionBase {
  type: "date" | "time" | "datetime" | "date_range";
}

export interface StarRatingQuestion extends QuestionBase {
  type: "star_rating";
  maxStars?: number;
  inIndex?: boolean;
}

export interface LikertQuestion extends QuestionBase {
  type: "likert";
  short?: Bilingual;
  inIndex?: boolean;
}

export interface MatrixQuestion extends QuestionBase {
  type: "matrix";
  rows: { key: string; label: Bilingual }[];
  columns: SurveyChoiceOption[];
}

export interface DisplayField extends QuestionBase {
  type: "heading" | "paragraph" | "divider" | "info_banner";
  variant?: "info" | "warning" | "success";
}

export interface DependentDropdownQuestion extends QuestionBase {
  type: "dependent_dropdown";
  options?: SurveyChoiceOption[];
}

export interface RepeaterQuestion extends QuestionBase {
  type: "repeater";
  minRecords?: number;
  maxRecords?: number;
  defaultRecords?: number;
  children: SurveyQuestion[];
}

export interface AdvancedField extends QuestionBase {
  type: "calculated" | "hidden" | "readonly" | "file_upload" | "image_upload" | "signature" | "gps";
}

export type SurveyQuestion =
  | SingleChoiceQuestion
  | DepartmentPickerQuestion
  | RatingQuestion
  | DepartmentRatingQuestion
  | TextQuestion
  | BasicInputQuestion
  | SelectionQuestion
  | DateTimeQuestion
  | StarRatingQuestion
  | LikertQuestion
  | MatrixQuestion
  | DisplayField
  | DependentDropdownQuestion
  | RepeaterQuestion
  | AdvancedField;

export type FieldType = SurveyQuestion["type"];

export interface SurveySection {
  key: string;
  title: Bilingual;
  description?: Bilingual;
  columns?: 1 | 2 | 3 | 4;
  questions: SurveyQuestion[];
}

export interface FormAppearance {
  layoutMode?: "single_page" | "multi_step";
  columns?: 1 | 2 | 3 | 4;
  showProgress?: boolean;
  showSectionNumbers?: boolean;
  showQuestionNumbers?: boolean;
  submitLabel?: Bilingual;
}

export interface FormSettings {
  collectionMode?: "round_based" | "continuous";
}

export interface SurveyDefinition {
  schemaVersion?: number;
  scale: SurveyScale;
  overallKey?: string | null;
  appearance?: FormAppearance;
  settings?: FormSettings;
  logicRules?: LogicRule[];
  crossFieldRules?: CrossFieldRule[];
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

/** Answers keyed by question key */
export type SurveyAnswers = Record<string, any>;

export interface MySurveyRound {
  round_id: string;
  name: string;
  opens_at?: string | null;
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
  version_number?: number | null;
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
  description?: string | null;
  description_am?: string | null;
  is_active: boolean;
  collection_mode?: "round_based" | "continuous";
  created_at?: string;
  updated_at?: string;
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
  round: {
    round_id: string;
    name: string;
    status: RoundStatus;
    opens_at?: string | null;
    closes_at?: string | null;
    version_number?: number | null;
  };
  compare_round: { round_id: string; name: string } | null;
  scale: SurveyScale;
  definition?: SurveyDefinition | null;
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
  dynamicFieldSummaries?: Array<
    | { key: string; type: string; label: Bilingual; n: number; min: number; max: number; sum: number; average: number }
    | { key: string; type: string; label: Bilingual; counts: Record<string, number> }
  >;
}

export interface SurveyTextAnswer {
  text: string;
  period: string;
  department: { name: string; name_am: string | null } | null;
}
