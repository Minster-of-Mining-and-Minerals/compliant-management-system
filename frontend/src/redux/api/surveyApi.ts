import { baseApi } from "../baseApi";
import type { PublicSurveyData, SubmitPublicSurveyPayload } from "../types/survey";

export const surveyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** Public (no login): the open round of a public survey, optionally opened from a QR code */
    getPublicSurvey: builder.query<PublicSurveyData, { code: string; qr?: string | null }>({
      query: ({ code, qr }) => ({
        url: `/surveys/public/${encodeURIComponent(code)}`,
        params: qr ? { qr } : undefined,
      }),
      transformResponse: (response: { data: PublicSurveyData }) => response.data,
    }),

    /** Public (no login): submit answers — needs a one-time CAPTCHA token */
    submitPublicSurvey: builder.mutation<{ success: boolean; message: string }, SubmitPublicSurveyPayload>({
      query: ({ code, ...body }) => ({
        url: `/surveys/public/${encodeURIComponent(code)}/responses`,
        method: "POST",
        body,
      }),
    }),
  }),
});

export const { useGetPublicSurveyQuery, useSubmitPublicSurveyMutation } = surveyApi;
