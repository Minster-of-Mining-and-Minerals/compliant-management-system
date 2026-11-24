import SurveyResultsPage from "@/features/survey/component/SurveyResultsPage";

const SurveyResults = async ({ params }: { params: Promise<{ roundId: string }> }) => {
  const { roundId } = await params;
  return <SurveyResultsPage roundId={roundId} />;
};

export default SurveyResults;
