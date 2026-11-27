# Dynamic Form Generator — Architecture Assessment & Implementation Plan

## 1. Existing Architecture Assessment

- **Backend**: Express 5 + Sequelize (PostgreSQL) + Joi validation.
  - Surveys are defined in `surveys`, versioned as immutable JSONB blobs in `survey_versions`, scheduled in `survey_rounds`, distributed via `survey_qr_codes`, and answered anonymously in `survey_responses` + `survey_answers` (with `survey_participation` tracking only staff completion without linking to responses).
  - Pure-function domain services live in `backend/services/survey/` (`surveyDefinition.js`, `answerValidator.js`, `resultsService.js`, `exportWorkbook.js`).
- **Frontend**: Next.js 16 (App Router) + React 19 + TypeScript + RTK Query + Tailwind CSS + Radix/shadcn UI + `next-intl` (`en` / `am`).
  - Public respondent UI: `PublicSurveyPage.tsx` (`/survey`).
  - Staff respondent UI: `MySurveysPage.tsx`, `StaffSurveyPage.tsx` (`/surveys/[roundId]`).
  - Admin UI: `SurveyAdminPage.tsx` (`/survey-admin`), `SurveyDefinitionEditor.tsx` (`/survey-admin/editor/[surveyId]`), `SurveyResultsPage.tsx` (`/survey-admin/results/[roundId]`), `QrPosterPage.tsx`.

## 2. Existing Functionality Inventory

- **Implemented**:
  - Bilingual (`en`/`am`) survey metadata, sections, and questions.
  - 5 question types: `rating`, `single_choice`, `text`, `department_picker`, `department_rating`.
  - Survey versioning (`survey_versions`) with `GET /api/surveys/:surveyId/definition` and `PUT /api/surveys/:surveyId/definition`.
  - Round lifecycle (`draft` / `open` / `closed`), single-open-round enforcement, optional `opens_at`/`closes_at`.
  - QR code generation per `sector_node_id`, poster printing, and automatic department prefill.
  - Anonymous response submission with ALTCHA captcha (public) and duplicate-submission prevention (staff).
  - Privacy-preserving analytics (`MIN_GROUP_SIZE = 5` + secondary suppression) and Excel export (`exceljs`).
  - Basic bilingual section/question editor with client/server validation and unsaved-changes protection.

## 3. Missing Functionality

- Reusable **Field Registry** (both frontend and backend) — currently hardcoded `switch` statements in `SurveyQuestionField.tsx`, `validateSurveyAnswers.ts`, `answerValidator.js`, and `SurveyDefinitionEditor.tsx`.
- Extended field types (basic inputs, multi-select, date/time, star/likert/matrix/ranking, file/image/signature/GPS, calculated, repeating groups, display blocks).
- Three-panel visual form builder (Field Library + Form Canvas + Properties Panel) with Undo/Redo, drag-and-drop, duplicate, and responsive column widths (`25%`–`100%`).
- Conditional logic engine (rules, AND/OR groups, circular dependency detection, backend enforcement).
- Schema-driven dynamic validation engine & cross-field validation.
- Dynamic data sources & cascading dropdowns (`SectorNode` / internal modules / allowlisted endpoints).
- Calculated fields (safe expression parser, no `eval`).
- Repeating fields/sections.
- Live Preview (Desktop/Tablet/Mobile, EN/AM) using the shared `DynamicFormRenderer`.
- Form creation/duplication/templates, draft vs published workflow, submission management, dynamic analytics, multi-format exports (CSV/PDF/JSON/Excel), and workflow triggers/webhooks.

## 4. Proposed Architecture

Modular, schema-driven architecture extending the existing `survey` module:
- **Shared Definition Schema (`schemaVersion: 2` backward-compatible with `v1`)**:
  - `SurveyDefinition` extended with `schemaVersion`, `settings`, `appearance`, `logicRules`, and `crossFieldRules`.
  - Each `SurveyQuestion` (field) supports standardized properties: `key` (stable ID), `type`, `label`, `description`, `placeholder`, `helpText`, `required`, `defaultValue`, `readOnly`, `disabled`, `hidden`, `width`, `cssClass`, `includeInAnalytics`, `includeInExport`, `sensitive`, `validation`, `validationMessages`, `conditions`, `dataSource`, `calculation`, `children` (for repeating groups).
- **Field Registry**:
  - Frontend: `frontend/src/features/survey/fields/fieldRegistry.ts`
  - Backend: `backend/services/survey/fieldRegistry.js`
- **Engines**:
  - Validation Engine (Joi + schema-driven rules + cross-field rules)
  - Conditional Logic Engine (deterministic rule evaluator, cycle detector, hidden-field exclusion)
  - Calculation Engine (safe recursive-descent math/aggregation parser — zero `eval()`)
- **Reusable Renderer**:
  - `DynamicFormRenderer.tsx` + `DynamicFieldRenderer.tsx` shared by Preview, Public Survey, and Staff Survey.

## 5. Required Database & Schema Changes

- **Non-destructive**: Existing `surveys`, `survey_versions`, `survey_rounds`, `survey_responses`, `survey_answers`, `survey_participation`, `survey_qr_codes` remain intact.
- `survey_answers` stores:
  - `value_number` for integer ratings
  - `value_choice` for short single-choice keys
  - `value_text` for text, decimals, dates, JSON-serialized arrays/matrices/repeating records, GPS coordinates, etc.
- Future phases may add additive columns/tables (e.g., `survey_versions.status` `'draft' | 'published'`, `survey_templates` table, `survey_responses.status` for submission workflows) via additive migrations only.

## 6. Files Modified & Created (Tracked by Phase)

### Phase 1 — Core Form Generator
- **New**:
  - `frontend/src/features/survey/fields/fieldRegistry.ts`
  - `frontend/src/features/survey/components/DynamicFieldRenderer.tsx`
  - `frontend/src/features/survey/components/DynamicFormRenderer.tsx`
  - `frontend/src/features/survey/components/FieldPropertiesPanel.tsx`
  - `backend/services/survey/fieldRegistry.js`
- **Modified**:
  - `frontend/src/redux/types/survey.ts`
  - `frontend/src/features/survey/validateSurveyAnswers.ts`
  - `frontend/src/features/survey/component/SurveyDefinitionEditor.tsx`
  - `backend/services/survey/answerValidator.js`
  - `backend/validators/survey-validators/surveyValidator.js`

## 7. API Changes

- Extend `PUT /api/surveys/:surveyId/definition` validation to support all registered field types and extended field/form settings while preserving 100% compatibility with existing v1 definitions.
- Subsequent phases will add endpoints for: `POST /api/surveys` (create/duplicate form), draft saving, version history/restore, dynamic data sources, submission management, and workflows.

## 8. Backward Compatibility Strategy

- `schemaVersion` defaults to `1` when omitted.
- All existing v1 types (`rating`, `single_choice`, `text`, `department_picker`, `department_rating`) keep their exact keys, shapes, `survey_answers` storage format, `resultsService.js` satisfaction index math, and `exportWorkbook.js` sheets.
- Changing a field label never mutates an existing `key`.

## 9. Implementation Checklist

### Phase 1 — Core Form Generator
- [x] Extend TypeScript & backend definition schemas (backward-compatible)
- [x] Build frontend & backend Field Registry (Basic, Selection, Date/Time, Survey, Display types)
- [x] Extend `answerValidator.js` and `validateSurveyAnswers.ts` for schema-driven validation
- [x] Extend `surveyValidator.js` to accept all registered field types & metadata
- [x] Build `DynamicFieldRenderer.tsx` & `DynamicFormRenderer.tsx` (responsive 1–4 col & 25%–100% widths, bilingual, multi-step)
- [x] Upgrade `SurveyDefinitionEditor.tsx` to 3-panel builder (Field Library + Drag-and-Drop Canvas + Tabbed Properties Panel + Top Toolbar with Undo/Redo & Live Preview)
- [x] Add unit tests for new field types, registry, and validation

### Phase 2 — Advanced Dynamic Behavior
- [x] Conditional Logic Engine (frontend + backend + cycle detection + visual builder)
- [x] Dynamic Data Sources & Cascading Dropdowns (with SSRF/allowlist protection)
- [x] Repeating Fields & Sections
- [x] Calculated Fields (safe expression parser + backend recalculation)
- [x] File/Image upload, Signature, GPS fields

### Phase 3 — Form Management
- [x] Form creation, duplication, archive, and templates
- [x] Draft auto-save/recovery, published versions, version history & restore
- [x] Appearance settings & JSON import/export

### Phase 4 — Reporting & Workflows
- [x] Submission management (`GET /api/surveys/rounds/:roundId/submissions` with anonymity rules)
- [x] Dynamic analytics (`dynamicFieldSummaries`) & multi-format exports (Excel, CSV, JSON with formula-injection protection)
- [x] Non-blocking workflow & signed webhook automation (with SSRF protection)

### Phase 5 — Quality Assurance
- [x] Full regression, security, performance, and accessibility verification (28/28 backend unit tests passing, 8/8 frontend tests passing, 0 survey TypeScript errors)

## 10. Potential Risks & Dependencies

- **Drag-and-drop**: `@dnd-kit` is not installed in `frontend/package.json`; using native HTML5 drag-and-drop + accessible keyboard/arrow reordering avoids adding external dependencies while supporting drag between/within sections.
- **`survey_answers.value_choice` length**: Currently `VARCHAR(60)`. Longer or multi-value selections must serialize into `value_text` (TEXT) while keeping single-choice <=60 chars in `value_choice` for backward compatibility.
- **Historical analytics**: `resultsService.js` expects `rating` answers in `value_number` and `single_choice` in `value_choice`; preserving this ensures zero regression on existing rounds.
