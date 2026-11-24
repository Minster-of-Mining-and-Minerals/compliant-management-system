import { baseApi } from "../baseApi";
import type {
  MySurveyRound,
  PublicSurveyData,
  StaffSurveyData,
  SubmitPublicSurveyPayload,
  SurveyAnswers,
} from "../types/survey";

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

    /** Staff: open internal survey rounds, with whether I already answered */
    getMySurveys: builder.query<MySurveyRound[], void>({
      query: () => "/surveys/mine",
      transformResponse: (response: { data: MySurveyRound[] }) => response.data,
      providesTags: [{ type: "Survey", id: "MINE" }],
    }),

    /** Staff: the questionnaire of one open internal round */
    getStaffSurvey: builder.query<StaffSurveyData, string>({
      query: (roundId) => `/surveys/rounds/${roundId}/form`,
      transformResponse: (response: { data: StaffSurveyData }) => response.data,
      providesTags: (_r, _e, roundId) => [{ type: "Survey", id: roundId }],
    }),

    /** Staff: submit anonymously (one response per round) */
    submitStaffSurvey: builder.mutation<{ success: boolean; message: string }, { roundId: string; answers: SurveyAnswers }>({
      query: ({ roundId, answers }) => ({
        url: `/surveys/rounds/${roundId}/responses`,
        method: "POST",
        body: { answers },
      }),
      invalidatesTags: (_r, _e, { roundId }) => [{ type: "Survey", id: "MINE" }, { type: "Survey", id: roundId }],
    }),
  }),
});

export const {
  useGetPublicSurveyQuery,
  useSubmitPublicSurveyMutation,
  useGetMySurveysQuery,
  useGetStaffSurveyQuery,
  useSubmitStaffSurveyMutation,
} = surveyApi;
