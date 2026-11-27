import type { MySurveyRound } from "@/redux/types/survey";

export const CLOSING_SOON_DAYS = 3;

export function isSurveyType(round: MySurveyRound): boolean {
  const code = round.survey.code.toLowerCase();
  return code.includes("satisfaction") || round.survey.title.toLowerCase().includes("survey");
}

export function getDaysRemaining(closesAt: string | null | undefined): number | null {
  if (!closesAt) return null;
  const diffMs = new Date(closesAt).getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function isClosingSoon(round: MySurveyRound, thresholdDays = CLOSING_SOON_DAYS): boolean {
  if (round.has_responded || !round.closes_at) return false;
  const days = getDaysRemaining(round.closes_at);
  return days !== null && days >= 0 && days <= thresholdDays;
}
