import SurveyDefinitionEditor from "@/features/survey/component/SurveyDefinitionEditor";

export default async function SurveyEditorPage({
  params,
}: {
  params: Promise<{ surveyId: string }>;
}) {
  const { surveyId } = await params;
  return <SurveyDefinitionEditor surveyId={surveyId} />;
}
