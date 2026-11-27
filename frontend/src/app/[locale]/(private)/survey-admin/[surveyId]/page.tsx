import FormManagementLayout from "@/features/survey/components/workspace/FormManagementLayout";

export default async function FormManagementPage({
  params,
}: {
  params: Promise<{ surveyId: string }>;
}) {
  const { surveyId } = await params;
  return <FormManagementLayout surveyId={surveyId} />;
}
