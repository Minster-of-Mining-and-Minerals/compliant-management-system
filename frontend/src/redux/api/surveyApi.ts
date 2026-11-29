import { baseApi } from "../baseApi";
import type {
  MySurveyRound,
  PublicSurveyData,
  StaffSurveyData,
  SubmitPublicSurveyPayload,
  SurveyAnswers,
  SurveyDefinition,
  SurveyListItem,
  SurveyQrCode,
  SurveyResults,
  SurveyTextAnswer,
} from "../types/survey";

export const surveyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** Public (no login): list all open public forms/surveys */
    listPublicSurveys: builder.query<
      (PublicSurveyData["survey"] & { round: { round_id: string; name: string; closes_at: string | null } })[],
      void
    >({
      query: () => "/surveys/public",
      transformResponse: (response: { data: any[] }) => response.data,
    }),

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
    getSurveyDefinition: builder.query<
      { survey_id: string; code: string; audience: string; title: string; title_am: string | null; description: string | null; description_am: string | null; latest_version: number; definition: SurveyDefinition },
      string
    >({
      query: (surveyId) => `/surveys/${surveyId}/definition`,
      transformResponse: (response: { data: any }) => response.data,
      providesTags: (_r, _e, surveyId) => [{ type: "Survey", id: `DEF-${surveyId}` }],
    }),

    updateSurveyDefinition: builder.mutation<
      { version_id: string; version_number: number; definition: SurveyDefinition },
      { surveyId: string; definition: SurveyDefinition }
    >({
      query: ({ surveyId, definition }) => ({
        url: `/surveys/${surveyId}/definition`,
        method: "PUT",
        body: { definition },
      }),
      transformResponse: (response: { data: any }) => response.data,
      invalidatesTags: (_r, _e, { surveyId }) => [
        { type: "Survey", id: `DEF-${surveyId}` },
        { type: "Survey", id: "LIST" },
      ],
    }),

    getSurveyDataSourceOptions: builder.query<
      { value: string; label: { en: string; am: string }; parentId?: string | null }[],
      { source: string; parentId?: string; search?: string }
    >({
      query: ({ source, parentId, search }) => ({
        url: "/surveys/data-sources/options",
        params: {
          source,
          ...(parentId ? { parentId } : {}),
          ...(search ? { search } : {}),
        },
      }),
      transformResponse: (response: { data: { value: string; label: { en: string; am: string }; parentId?: string | null }[] }) => response.data,
    }),

    createSurvey: builder.mutation<
      SurveyListItem,
      {
        code: string;
        audience: "internal" | "external";
        title: string;
        title_am?: string;
        description?: string;
        description_am?: string;
        definition?: SurveyDefinition;
      }
    >({
      query: (body) => ({ url: "/surveys", method: "POST", body }),
      transformResponse: (response: { data: SurveyListItem }) => response.data,
      invalidatesTags: [{ type: "Survey", id: "LIST" }],
    }),

    updateSurveyMetadata: builder.mutation<
      SurveyListItem,
      {
        surveyId: string;
        title?: string;
        title_am?: string;
        description?: string;
        description_am?: string;
        audience?: "internal" | "external";
      }
    >({
      query: ({ surveyId, ...body }) => ({ url: `/surveys/${surveyId}`, method: "PATCH", body }),
      transformResponse: (response: { data: SurveyListItem }) => response.data,
      invalidatesTags: [{ type: "Survey", id: "LIST" }],
    }),

    listRoundSubmissions: builder.query<
      {
        suppressed: boolean;
        min_group_size?: number;
        data: {
          response_id: string;
          period: string;
          channel: string;
          department: { name: string; name_am: string | null } | null;
          answers: {
            question_key: string;
            item_key: string | null;
            value_number: number | null;
            value_choice: string | null;
            value_text: string | null;
          }[];
        }[];
        meta: { page: number; limit: number; total: number; totalPages: number };
      },
      { roundId: string; page?: number; limit?: number; department?: string }
    >({
      query: ({ roundId, ...params }) => ({
        url: `/surveys/rounds/${roundId}/submissions`,
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")),
      }),
    }),

    duplicateSurvey: builder.mutation<SurveyListItem, string>({
      query: (surveyId) => ({ url: `/surveys/${surveyId}/duplicate`, method: "POST" }),
      transformResponse: (response: { data: SurveyListItem }) => response.data,
      invalidatesTags: [{ type: "Survey", id: "LIST" }],
    }),

    toggleArchiveSurvey: builder.mutation<SurveyListItem, { surveyId: string; is_active: boolean }>({
      query: ({ surveyId, is_active }) => ({ url: `/surveys/${surveyId}/archive`, method: "PATCH", body: { is_active } }),
      transformResponse: (response: { data: SurveyListItem }) => response.data,
      invalidatesTags: [{ type: "Survey", id: "LIST" }, { type: "Survey", id: "MINE" }],
    }),

    startCollecting: builder.mutation<
      unknown,
      { surveyId: string; roundId?: string; name?: string; opens_at?: string | null; closes_at?: string | null }
    >({
      query: ({ surveyId, ...body }) => ({
        url: `/surveys/${surveyId}/start-collecting`,
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Survey", id: "LIST" }, { type: "Survey", id: "MINE" }],
    }),

    stopCollecting: builder.mutation<unknown, string>({
      query: (surveyId) => ({
        url: `/surveys/${surveyId}/stop-collecting`,
        method: "POST",
      }),
      invalidatesTags: [{ type: "Survey", id: "LIST" }, { type: "Survey", id: "MINE" }],
    }),

    listSurveyVersions: builder.query<
      {
        version_id: string;
        version_number: number;
        created_at: string;
        creator: { full_name: string; email: string } | null;
        section_count: number;
        field_count: number;
        rounds: { round_id: string; name: string; status: string }[];
      }[],
      string
    >({
      query: (surveyId) => `/surveys/${surveyId}/versions`,
      transformResponse: (response: { data: any[] }) => response.data,
      providesTags: (_r, _e, surveyId) => [{ type: "Survey", id: `VER-${surveyId}` }],
    }),

    restoreSurveyVersion: builder.mutation<
      { version_id: string; version_number: number; definition: SurveyDefinition },
      { surveyId: string; versionId: string }
    >({
      query: ({ surveyId, versionId }) => ({
        url: `/surveys/${surveyId}/versions/${versionId}/restore`,
        method: "POST",
      }),
      transformResponse: (response: { data: any }) => response.data,
      invalidatesTags: (_r, _e, { surveyId }) => [
        { type: "Survey", id: `DEF-${surveyId}` },
        { type: "Survey", id: `VER-${surveyId}` },
        { type: "Survey", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useListPublicSurveysQuery,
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
  useGetSurveyDefinitionQuery,
  useUpdateSurveyDefinitionMutation,
  useGetSurveyDataSourceOptionsQuery,
  useCreateSurveyMutation,
  useUpdateSurveyMetadataMutation,
  useListRoundSubmissionsQuery,
  useDuplicateSurveyMutation,
  useToggleArchiveSurveyMutation,
  useStartCollectingMutation,
  useStopCollectingMutation,
  useListSurveyVersionsQuery,
  useRestoreSurveyVersionMutation,
} = surveyApi;
