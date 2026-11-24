import StaffSurveyForm from "@/features/survey/component/StaffSurveyForm";

const SurveyQuestionnaire = async ({ params }: { params: Promise<{ roundId: string }> }) => {
  const { roundId } = await params;
  return <StaffSurveyForm roundId={roundId} />;
};

export default SurveyQuestionnaire;
