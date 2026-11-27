"use client";

import type { SurveyListItem } from "@/redux/types/survey";
import type { FormActionCallbacks } from "./FormActionsMenu";
import FormCard from "./FormCard";

export default function FormGridView({
  surveys,
  canManage,
  callbacks,
}: {
  surveys: SurveyListItem[];
  canManage: boolean;
  callbacks: FormActionCallbacks;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {surveys.map((survey) => (
        <FormCard
          key={survey.survey_id}
          survey={survey}
          canManage={canManage}
          callbacks={callbacks}
        />
      ))}
    </div>
  );
}
