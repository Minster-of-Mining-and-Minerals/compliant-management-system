import { Suspense } from "react";
import PublicSurveyPage from "@/features/survey/component/PublicSurveyPage";

// Reads ?qr=CODE from the URL (service-desk QR posters), so it renders inside Suspense
const SatisfactionSurvey = () => {
  return (
    <Suspense fallback={null}>
      <PublicSurveyPage />
    </Suspense>
  );
};

export default SatisfactionSurvey;
