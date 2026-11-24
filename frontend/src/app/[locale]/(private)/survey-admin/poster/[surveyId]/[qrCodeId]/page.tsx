import QrPosterPage from "@/features/survey/component/QrPosterPage";

const SurveyQrPoster = async ({ params }: { params: Promise<{ surveyId: string; qrCodeId: string }> }) => {
  const { surveyId, qrCodeId } = await params;
  return <QrPosterPage surveyId={surveyId} qrCodeId={qrCodeId} />;
};

export default SurveyQrPoster;
