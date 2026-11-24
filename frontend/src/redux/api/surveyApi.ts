import { baseApi } from "../baseApi";
import type {
  MySurveyRound,
  PublicSurveyData,
  StaffSurveyData,
  SubmitPublicSurveyPayload,
  SurveyAnswers,
  SurveyListItem,
  SurveyQrCode,
  SurveyResults,
  SurveyTextAnswer,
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

    /* ---------------- Management (survey:manage / survey:view_results) ---------------- */

    listSurveys: builder.query<SurveyListItem[], void>({
      query: () => "/surveys",
      transformResponse: (response: { data: SurveyListItem[] }) => response.data,
      providesTags: [{ type: "Survey", id: "LIST" }],
    }),

    createSurveyRound: builder.mutation<unknown, { surveyId: string; name: string; opens_at?: string | null; closes_at?: string | null }>({
      query: ({ surveyId, ...body }) => ({ url: `/surveys/${surveyId}/rounds`, method: "POST", body }),
      invalidatesTags: [{ type: "Survey", id: "LIST" }],
    }),

    updateSurveyRoundStatus: builder.mutation<unknown, { roundId: string; status: "open" | "closed" }>({
      query: ({ roundId, status }) => ({ url: `/surveys/rounds/${roundId}/status`, method: "PATCH", body: { status } }),
      invalidatesTags: [{ type: "Survey", id: "LIST" }, { type: "Survey", id: "MINE" }],
    }),

    listSurveyQrCodes: builder.query<SurveyQrCode[], string>({
      query: (surveyId) => `/surveys/${surveyId}/qr-codes`,
      transformResponse: (response: { data: SurveyQrCode[] }) => response.data,
      providesTags: (_r, _e, surveyId) => [{ type: "Survey", id: `QR-${surveyId}` }],
    }),

    createSurveyQrCode: builder.mutation<SurveyQrCode, { surveyId: string; sector_node_id: string }>({
      query: ({ surveyId, sector_node_id }) => ({ url: `/surveys/${surveyId}/qr-codes`, method: "POST", body: { sector_node_id } }),
      transformResponse: (response: { data: SurveyQrCode }) => response.data,
      invalidatesTags: (_r, _e, { surveyId }) => [{ type: "Survey", id: `QR-${surveyId}` }],
    }),

    updateSurveyQrCode: builder.mutation<SurveyQrCode, { surveyId: string; qrCodeId: string; is_active: boolean }>({
      query: ({ qrCodeId, is_active }) => ({ url: `/surveys/qr-codes/${qrCodeId}`, method: "PATCH", body: { is_active } }),
      invalidatesTags: (_r, _e, { surveyId }) => [{ type: "Survey", id: `QR-${surveyId}` }],
    }),

    getSurveyResults: builder.query<SurveyResults, { roundId: string; groupBy?: string; department?: string; compare?: string }>({
      query: ({ roundId, ...params }) => ({
        url: `/surveys/rounds/${roundId}/results`,
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v)),
      }),
      transformResponse: (response: { data: SurveyResults }) => response.data,
    }),

    getSurveyTextAnswers: builder.query<
      { data: SurveyTextAnswer[]; meta: { page: number; limit: number; total: number; totalPages: number } },
      { roundId: string; question: string; search?: string; department?: string; page?: number }
    >({
      query: ({ roundId, ...params }) => ({
        url: `/surveys/rounds/${roundId}/answers`,
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")),
      }),
    }),
  }),
});

export const {
  useGetPublicSurveyQuery,
  useSubmitPublicSurveyMutation,
  useGetMySurveysQuery,
  useGetStaffSurveyQuery,
  useSubmitStaffSurveyMutation,
  useListSurveysQuery,
  useCreateSurveyRoundMutation,
  useUpdateSurveyRoundStatusMutation,
  useListSurveyQrCodesQuery,
  useCreateSurveyQrCodeMutation,
  useUpdateSurveyQrCodeMutation,
  useGetSurveyResultsQuery,
  useGetSurveyTextAnswersQuery,
} = surveyApi;
