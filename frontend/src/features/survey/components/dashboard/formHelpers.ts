import { ClipboardList, FileSpreadsheet, ShieldAlert, Wrench } from "lucide-react";
import type { SurveyListItem, SurveyRoundSummary } from "@/redux/types/survey";

export type DerivedFormStatus = "active" | "draft" | "archived";
export type DerivedFormType = "survey" | "form";
export type CollectionStatus = "accepting" | "not_accepting" | "scheduled" | "not_published" | "archived";

export function getOpenRound(survey: SurveyListItem): SurveyRoundSummary | undefined {
  return survey.rounds.find((r) => r.status === "open");
}

export function getCollectionStatus(survey: SurveyListItem): CollectionStatus {
  if (!survey.is_active) return "archived";
  if (!survey.latest_version) return "not_published";
  const openRound = getOpenRound(survey);
  if (!openRound) return "not_accepting";
  const now = new Date();
  if (openRound.opens_at && new Date(openRound.opens_at) > now) return "scheduled";
  if (openRound.closes_at && new Date(openRound.closes_at) <= now) return "not_accepting";
  return "accepting";
}

/**
 * Form status is distinct from collection round status:
 * - archived: is_active === false
 * - active: is_active === true and has at least one open or closed round
 * - draft: is_active === true and has no open/closed rounds yet
 */
export function getFormStatus(survey: SurveyListItem): DerivedFormStatus {
  if (!survey.is_active) return "archived";
  const hasLaunchedRound = survey.rounds.some((r) => r.status === "open" || r.status === "closed");
  return hasLaunchedRound ? "active" : "draft";
}

export function getFormType(survey: SurveyListItem): DerivedFormType {
  if (
    survey.code.includes("satisfaction") ||
    survey.title.toLowerCase().includes("survey")
  ) {
    return "survey";
  }
  return "form";
}

export function getFormIcon(survey: SurveyListItem) {
  const code = survey.code.toLowerCase();
  if (code.includes("inspection")) return Wrench;
  if (code.includes("incident")) return ShieldAlert;
  if (getFormType(survey) === "survey") return ClipboardList;
  return FileSpreadsheet;
}

export function getTotalResponses(survey: SurveyListItem): number {
  return survey.rounds.reduce((sum, r) => sum + (r.responses || 0), 0);
}

export function getActiveRoundsCount(survey: SurveyListItem): number {
  return survey.rounds.filter((r) => r.status === "open").length;
}

export function isAnonymousSurvey(survey: SurveyListItem): boolean {
  return getFormType(survey) === "survey";
}
