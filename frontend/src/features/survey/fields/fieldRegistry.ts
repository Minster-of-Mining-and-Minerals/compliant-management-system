import type { LucideIcon } from "lucide-react";
import {
  AlertCircle,
  AlignLeft,
  ArrowUpDown,
  Building2,
  Calculator,
  Calendar,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  ChevronDownSquare,
  Clock,
  EyeOff,
  FileUp,
  GitBranch,
  Grid3X3,
  Hash,
  Heading,
  ImageUp,
  KeyRound,
  ListChecks,
  ListFilter,
  Lock,
  Mail,
  MapPin,
  Minus,
  PenTool,
  Percent,
  Phone,
  Pilcrow,
  Radio,
  Repeat,
  Search,
  SlidersHorizontal,
  Star,
  ToggleLeft,
  Type,
  Link2,
} from "lucide-react";
import type { Bilingual, FieldType, SurveyQuestion } from "@/redux/types/survey";

export type FieldCategory = "basic" | "selection" | "datetime" | "survey" | "advanced" | "display";

export interface FieldCategoryMeta {
  id: FieldCategory;
  label: string;
}

export const FIELD_CATEGORIES: FieldCategoryMeta[] = [
  { id: "basic", label: "Basic Fields" },
  { id: "selection", label: "Selection Fields" },
  { id: "datetime", label: "Date & Time" },
  { id: "survey", label: "Survey & Assessment" },
  { id: "advanced", label: "Advanced & Dynamic" },
  { id: "display", label: "Display & Layout" },
];

export interface FieldRegistryEntry {
  type: FieldType;
  category: FieldCategory;
  label: string;
  description: string;
  icon: LucideIcon;
  isDisplayOnly?: boolean;
  supportsOptions?: boolean;
  supportsPlaceholder?: boolean;
  supportsTextValidation?: boolean;
  supportsNumberValidation?: boolean;
  supportsDateValidation?: boolean;
  defaultConfig: () => SurveyQuestion;
}

const uid = () => `fld_${Math.random().toString(36).slice(2, 8)}`;
const emptyBilingual = (): Bilingual => ({ en: "", am: "" });

export const FIELD_REGISTRY: Record<FieldType, FieldRegistryEntry> = {
  /* ---------------- Basic Fields ---------------- */
  short_text: {
    type: "short_text",
    category: "basic",
    label: "Short text",
    description: "Single-line text input",
    icon: Type,
    supportsPlaceholder: true,
    supportsTextValidation: true,
    defaultConfig: () => ({ key: uid(), type: "short_text", label: emptyBilingual(), required: false, width: "100", maxLength: 255 }),
  },
  long_text: {
    type: "long_text",
    category: "basic",
    label: "Long text",
    description: "Multi-line paragraph textarea",
    icon: AlignLeft,
    supportsPlaceholder: true,
    supportsTextValidation: true,
    defaultConfig: () => ({ key: uid(), type: "long_text", label: emptyBilingual(), required: false, width: "100", maxLength: 2000 }),
  },
  text: {
    type: "text",
    category: "basic",
    label: "Free text (Legacy)",
    description: "Standard multi-line survey text box",
    icon: AlignLeft,
    supportsPlaceholder: true,
    supportsTextValidation: true,
    defaultConfig: () => ({ key: uid(), type: "text", label: emptyBilingual(), required: false, width: "100", maxLength: 2000 }),
  },
  number: {
    type: "number",
    category: "basic",
    label: "Number",
    description: "Whole integer value",
    icon: Hash,
    supportsPlaceholder: true,
    supportsNumberValidation: true,
    defaultConfig: () => ({ key: uid(), type: "number", label: emptyBilingual(), required: false, width: "50", validation: { integerOnly: true } }),
  },
  decimal: {
    type: "decimal",
    category: "basic",
    label: "Decimal",
    description: "Numeric value with decimals",
    icon: Percent,
    supportsPlaceholder: true,
    supportsNumberValidation: true,
    defaultConfig: () => ({ key: uid(), type: "decimal", label: emptyBilingual(), required: false, width: "50", validation: { decimals: 2 } }),
  },
  email: {
    type: "email",
    category: "basic",
    label: "Email",
    description: "Validated email address",
    icon: Mail,
    supportsPlaceholder: true,
    defaultConfig: () => ({ key: uid(), type: "email", label: emptyBilingual(), required: false, width: "50" }),
  },
  phone: {
    type: "phone",
    category: "basic",
    label: "Phone number",
    description: "Telephone number input",
    icon: Phone,
    supportsPlaceholder: true,
    defaultConfig: () => ({ key: uid(), type: "phone", label: emptyBilingual(), required: false, width: "50" }),
  },
  url: {
    type: "url",
    category: "basic",
    label: "Website URL",
    description: "Validated http/https link",
    icon: Link2,
    supportsPlaceholder: true,
    defaultConfig: () => ({ key: uid(), type: "url", label: emptyBilingual(), required: false, width: "100" }),
  },
  password: {
    type: "password",
    category: "basic",
    label: "Password / Secret",
    description: "Masked text input",
    icon: KeyRound,
    supportsPlaceholder: true,
    supportsTextValidation: true,
    defaultConfig: () => ({ key: uid(), type: "password", label: emptyBilingual(), required: false, width: "50", sensitive: true }),
  },
  yes_no: {
    type: "yes_no",
    category: "basic",
    label: "Yes / No",
    description: "Binary toggle choice",
    icon: ToggleLeft,
    defaultConfig: () => ({ key: uid(), type: "yes_no", label: emptyBilingual(), required: false, width: "50" }),
  },
  checkbox: {
    type: "checkbox",
    category: "basic",
    label: "Checkbox",
    description: "Single agreement or confirmation box",
    icon: CheckSquare,
    defaultConfig: () => ({ key: uid(), type: "checkbox", label: emptyBilingual(), required: false, width: "100" }),
  },

  /* ---------------- Selection Fields ---------------- */
  single_choice: {
    type: "single_choice",
    category: "selection",
    label: "Single choice",
    description: "Radio / chip selection (one answer)",
    icon: Radio,
    supportsOptions: true,
    defaultConfig: () => ({
      key: uid(),
      type: "single_choice",
      label: emptyBilingual(),
      required: true,
      width: "100",
      options: [
        { value: uid(), label: { en: "Option 1", am: "" } },
        { value: uid(), label: { en: "Option 2", am: "" } },
      ],
    }),
  },
  multiple_choice: {
    type: "multiple_choice",
    category: "selection",
    label: "Multiple choice",
    description: "Checkboxes (select many)",
    icon: ListChecks,
    supportsOptions: true,
    defaultConfig: () => ({
      key: uid(),
      type: "multiple_choice",
      label: emptyBilingual(),
      required: false,
      width: "100",
      options: [
        { value: uid(), label: { en: "Option 1", am: "" } },
        { value: uid(), label: { en: "Option 2", am: "" } },
      ],
    }),
  },
  dropdown: {
    type: "dropdown",
    category: "selection",
    label: "Dropdown",
    description: "Compact single-select menu",
    icon: ChevronDownSquare,
    supportsOptions: true,
    supportsPlaceholder: true,
    defaultConfig: () => ({
      key: uid(),
      type: "dropdown",
      label: emptyBilingual(),
      required: false,
      width: "50",
      options: [
        { value: uid(), label: { en: "Option 1", am: "" } },
        { value: uid(), label: { en: "Option 2", am: "" } },
      ],
    }),
  },
  searchable_dropdown: {
    type: "searchable_dropdown",
    category: "selection",
    label: "Searchable dropdown",
    description: "Filterable dropdown for long lists",
    icon: Search,
    supportsOptions: true,
    supportsPlaceholder: true,
    defaultConfig: () => ({
      key: uid(),
      type: "searchable_dropdown",
      label: emptyBilingual(),
      required: false,
      width: "50",
      options: [
        { value: uid(), label: { en: "Option 1", am: "" } },
        { value: uid(), label: { en: "Option 2", am: "" } },
      ],
    }),
  },
  multi_select: {
    type: "multi_select",
    category: "selection",
    label: "Multi-select tags",
    description: "Select multiple options as tags",
    icon: ListFilter,
    supportsOptions: true,
    defaultConfig: () => ({
      key: uid(),
      type: "multi_select",
      label: emptyBilingual(),
      required: false,
      width: "100",
      options: [
        { value: uid(), label: { en: "Option 1", am: "" } },
        { value: uid(), label: { en: "Option 2", am: "" } },
      ],
    }),
  },

  /* ---------------- Date & Time Fields ---------------- */
  date: {
    type: "date",
    category: "datetime",
    label: "Date picker",
    description: "Calendar date (YYYY-MM-DD)",
    icon: Calendar,
    supportsDateValidation: true,
    defaultConfig: () => ({ key: uid(), type: "date", label: emptyBilingual(), required: false, width: "50" }),
  },
  time: {
    type: "time",
    category: "datetime",
    label: "Time picker",
    description: "Time of day (HH:MM)",
    icon: Clock,
    defaultConfig: () => ({ key: uid(), type: "time", label: emptyBilingual(), required: false, width: "50" }),
  },
  datetime: {
    type: "datetime",
    category: "datetime",
    label: "Date & time",
    description: "Combined date and time input",
    icon: CalendarClock,
    supportsDateValidation: true,
    defaultConfig: () => ({ key: uid(), type: "datetime", label: emptyBilingual(), required: false, width: "50" }),
  },
  date_range: {
    type: "date_range",
    category: "datetime",
    label: "Date range",
    description: "Start date to end date",
    icon: CalendarRange,
    supportsDateValidation: true,
    defaultConfig: () => ({ key: uid(), type: "date_range", label: emptyBilingual(), required: false, width: "100" }),
  },

  /* ---------------- Survey & Assessment Fields ---------------- */
  rating: {
    type: "rating",
    category: "survey",
    label: "Rating (1–5 scale)",
    description: "Numeric satisfaction statement",
    icon: SlidersHorizontal,
    defaultConfig: () => ({ key: uid(), type: "rating", label: emptyBilingual(), required: true, inIndex: true, width: "100" }),
  },
  star_rating: {
    type: "star_rating",
    category: "survey",
    label: "Star rating",
    description: "Interactive star rating",
    icon: Star,
    defaultConfig: () => ({ key: uid(), type: "star_rating", label: emptyBilingual(), required: false, maxStars: 5, inIndex: true, width: "100" }),
  },
  likert: {
    type: "likert",
    category: "survey",
    label: "Likert scale",
    description: "Agreement / satisfaction scale with labels",
    icon: SlidersHorizontal,
    defaultConfig: () => ({ key: uid(), type: "likert", label: emptyBilingual(), required: true, inIndex: true, width: "100" }),
  },
  matrix: {
    type: "matrix",
    category: "survey",
    label: "Matrix / Grid",
    description: "Evaluate multiple rows against columns",
    icon: Grid3X3,
    defaultConfig: () => ({
      key: uid(),
      type: "matrix",
      label: emptyBilingual(),
      required: false,
      width: "100",
      rows: [{ key: uid(), label: { en: "Item 1", am: "" } }],
      columns: [
        { value: "poor", label: { en: "Poor", am: "" } },
        { value: "fair", label: { en: "Fair", am: "" } },
        { value: "good", label: { en: "Good", am: "" } },
      ],
    }),
  },
  ranking: {
    type: "ranking",
    category: "survey",
    label: "Ranking",
    description: "Order options by preference",
    icon: ArrowUpDown,
    supportsOptions: true,
    defaultConfig: () => ({
      key: uid(),
      type: "ranking",
      label: emptyBilingual(),
      required: false,
      width: "100",
      options: [
        { value: uid(), label: { en: "First choice", am: "" } },
        { value: uid(), label: { en: "Second choice", am: "" } },
      ],
    }),
  },
  department_picker: {
    type: "department_picker",
    category: "survey",
    label: "Department picker",
    description: "Ministry sector & department selector",
    icon: Building2,
    defaultConfig: () => ({ key: uid(), type: "department_picker", label: { en: "Department or service you visited", am: "የጎበኙት የአገልግሎት ክፍል" }, required: true, width: "100" }),
  },
  department_rating: {
    type: "department_rating",
    category: "survey",
    label: "Department rating",
    description: "Rate a list of internal departments",
    icon: Building2,
    defaultConfig: () => ({
      key: uid(),
      type: "department_rating",
      label: emptyBilingual(),
      required: false,
      allowNotUsed: true,
      width: "100",
      items: [{ key: uid(), label: { en: "Department 1", am: "" } }],
    }),
  },

  /* ---------------- Display Components ---------------- */
  heading: {
    type: "heading",
    category: "display",
    label: "Heading",
    description: "Section subheading text",
    icon: Heading,
    isDisplayOnly: true,
    defaultConfig: () => ({ key: uid(), type: "heading", label: { en: "Heading", am: "" }, width: "100" }),
  },
  paragraph: {
    type: "paragraph",
    category: "display",
    label: "Paragraph",
    description: "Static descriptive text block",
    icon: Pilcrow,
    isDisplayOnly: true,
    defaultConfig: () => ({ key: uid(), type: "paragraph", label: { en: "Information text", am: "" }, width: "100" }),
  },
  divider: {
    type: "divider",
    category: "display",
    label: "Divider",
    description: "Horizontal visual separator",
    icon: Minus,
    isDisplayOnly: true,
    defaultConfig: () => ({ key: uid(), type: "divider", label: { en: "Divider", am: "" }, width: "100" }),
  },
  info_banner: {
    type: "info_banner",
    category: "display",
    label: "Info / Warning box",
    description: "Highlighted notice for respondents",
    icon: AlertCircle,
    isDisplayOnly: true,
    defaultConfig: () => ({ key: uid(), type: "info_banner", label: { en: "Important notice", am: "" }, variant: "info", width: "100" }),
  },

  /* ---------------- Phase 2 Advanced Fields ---------------- */
  dependent_dropdown: {
    type: "dependent_dropdown",
    category: "selection",
    label: "Dependent dropdown",
    description: "Cascading options filtered by a parent field",
    icon: GitBranch,
    supportsOptions: true,
    supportsPlaceholder: true,
    defaultConfig: () => ({
      key: uid(),
      type: "dependent_dropdown",
      label: emptyBilingual(),
      required: false,
      width: "50",
      dataSource: { type: "departments", dependsOn: "" },
      options: [],
    }),
  },
  calculated: {
    type: "calculated",
    category: "advanced",
    label: "Calculated field",
    description: "Auto-computed value from a formula",
    icon: Calculator,
    defaultConfig: () => ({
      key: uid(),
      type: "calculated",
      label: emptyBilingual(),
      readOnly: true,
      width: "50",
      calculation: { formula: "" },
    }),
  },
  hidden: {
    type: "hidden",
    category: "advanced",
    label: "Hidden field",
    description: "Stores default or rule-set metadata",
    icon: EyeOff,
    defaultConfig: () => ({ key: uid(), type: "hidden", label: { en: "Hidden field", am: "" }, hidden: true, width: "100" }),
  },
  readonly: {
    type: "readonly",
    category: "advanced",
    label: "Read-only field",
    description: "Displays a non-editable default value",
    icon: Lock,
    defaultConfig: () => ({ key: uid(), type: "readonly", label: emptyBilingual(), readOnly: true, width: "50" }),
  },
  repeater: {
    type: "repeater",
    category: "advanced",
    label: "Repeating group",
    description: "Allow respondents to add multiple records",
    icon: Repeat,
    defaultConfig: () => ({
      key: uid(),
      type: "repeater",
      label: emptyBilingual(),
      width: "100",
      minRecords: 1,
      maxRecords: 10,
      defaultRecords: 1,
      children: [
        { key: uid(), type: "short_text", label: { en: "Item name", am: "" }, required: true, width: "50" },
      ],
    }),
  },
  file_upload: {
    type: "file_upload",
    category: "advanced",
    label: "File upload",
    description: "Attach document(s) or evidence",
    icon: FileUp,
    defaultConfig: () => ({ key: uid(), type: "file_upload", label: emptyBilingual(), required: false, width: "100" }),
  },
  image_upload: {
    type: "image_upload",
    category: "advanced",
    label: "Image upload",
    description: "Attach photo(s) with preview",
    icon: ImageUp,
    defaultConfig: () => ({ key: uid(), type: "image_upload", label: emptyBilingual(), required: false, width: "100" }),
  },
  signature: {
    type: "signature",
    category: "advanced",
    label: "Signature pad",
    description: "Capture respondent handwritten signature",
    icon: PenTool,
    defaultConfig: () => ({ key: uid(), type: "signature", label: emptyBilingual(), required: false, width: "100" }),
  },
  gps: {
    type: "gps",
    category: "advanced",
    label: "GPS coordinates",
    description: "Capture latitude & longitude location",
    icon: MapPin,
    defaultConfig: () => ({ key: uid(), type: "gps", label: emptyBilingual(), required: false, width: "50" }),
  },
};

export const FIELD_LIST = Object.values(FIELD_REGISTRY);

export function getFieldMeta(type: string): FieldRegistryEntry | undefined {
  return FIELD_REGISTRY[type as FieldType];
}

export function createDefaultField(type: FieldType): SurveyQuestion {
  return FIELD_REGISTRY[type].defaultConfig();
}
