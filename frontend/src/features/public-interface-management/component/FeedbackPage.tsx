"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextArea } from "@/components/ui/textarea";
import { useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowRight, Star } from "lucide-react";
import PublicPageBanner from "@/components/layout/PublicPageBanner";
import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { localizedName } from "@/utils/localizedName";
import { useGetSectorNodesQuery } from "@/redux/api/sectorNodeApi";
import { useCreateFeedbackMutation } from "@/redux/api/feedbackApi";
import { toast } from "sonner";
import CaptchaField, { type CaptchaFieldHandle } from "@/components/common/CaptchaField";
import { Field, FieldMessage, RequiredMark, focusFirstInvalid } from "@/components/ui/field";
import { hasErrors, type FormErrors, serverFieldErrors } from "@/utils/validation";

// Mirrors backend feedbackValidator
const FEEDBACK_MIN = 10;
const FEEDBACK_MAX = 5000;
const NAME_MIN = 2;

type FeedbackField = "fullName" | "feedback" | "rating";

const FeedbackPage = () => {
  const [sectorId, setSectorId] = useState("");
  const [fullName, setFullName] = useState("");
  const [feedbackDescription, setFeedbackDescription] = useState("");
  const [rating, setRating] = useState<number>(0);
  const t = useTranslations("Feedback");
  const locale = useLocale();

  // RTK Queries - Fix: Extract data from response
  const { data: sectorNodesResponse = {}, isLoading: sectorsLoading, isError: sectorsError } = useGetSectorNodesQuery({ limit: 1000 }); // paginated (default 10) — the picker needs every sector
  const sectorNodesData = sectorNodesResponse?.data || [];

  const [createFeedback, { isLoading: isSubmitting }] = useCreateFeedbackMutation();
  const tCaptcha = useTranslations("Captcha");
  const captchaRef = useRef<CaptchaFieldHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState<string | undefined>();

  const handleCaptchaChange = (token: string | null) => {
    setCaptchaToken(token);
    if (token) setCaptchaError(undefined);
  };
  const [errors, setErrors] = useState<FormErrors<FeedbackField>>({});

  const clearError = (field: FeedbackField) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  // Filter sectors - Fix: Use sectorNodesData instead of data
  const root = sectorNodesData.filter((item) => item.parent_id === null);
  const sectors = root.flatMap((rootItem) => rootItem.children || []);

  const handleSectorChange = (value: string) => {
    setSectorId(value);
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Same rules as the backend feedback validator; all errors shown at once
    const text = feedbackDescription.trim();
    const name = fullName.trim();
    const nextErrors: FormErrors<FeedbackField> = {
      fullName: name && name.length < NAME_MIN ? t("validation.fullNameMin", { min: NAME_MIN }) : undefined,
      feedback: !text
        ? t("validation.feedbackRequired")
        : text.length < FEEDBACK_MIN
          ? t("validation.feedbackMin", { min: FEEDBACK_MIN })
          : text.length > FEEDBACK_MAX
            ? t("validation.feedbackMax", { max: FEEDBACK_MAX })
            : undefined,
      rating: rating === 0 ? t("validation.ratingRequired") : undefined,
    };
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      focusFirstInvalid();
      return;
    }

    if (!captchaToken) {
      setCaptchaError(tCaptcha("required"));
      focusFirstInvalid();
      return;
    }

    try {
      const feedbackData = {
        sector_node_id: sectorId || null,
        full_name: fullName.trim() || "Anonymous",
        feedback: feedbackDescription.trim(),
        rating,
        altcha: captchaToken,
      };

      const result = await createFeedback(feedbackData).unwrap();
      toast.success(t("toast.success.submitted"));

      // Reset form
      setSectorId("");
      setFullName("");
      setFeedbackDescription("");
      setRating(0);
    } catch (error: any) {
      // Validation / "already exists" errors from the server go under their fields
      const fieldErrors = serverFieldErrors(error, { full_name: "fullName", feedback: "feedback", rating: "rating" });
      if (fieldErrors) {
        setErrors(fieldErrors);
        focusFirstInvalid();
        return;
      }
      console.error("Error submitting feedback:", error);

      if (error.data?.code === "CAPTCHA_FAILED") {
        setCaptchaError(tCaptcha("failed"));
        focusFirstInvalid();
        return;
      }
      // Not a field problem (server or network failure): a toast is the right place
      toast.error(error.data?.message || error.message || t("toast.error.unexpected"));
    } finally {
      // Each token can be used once, so ask for a fresh check after every attempt
      captchaRef.current?.reset();
    }
  };

  const handleCancel = () => {
    // Reset form
    setSectorId("");
    setFullName("");
    setFeedbackDescription("");
    setRating(0);
    setErrors({});
  };

  return (
    <>
    <PublicPageBanner title={t("title")} subtitle={t("description")} breadcrumb={t("title")} />

    <main className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 -mt-20 pb-16">
      <div className="grid grid-cols-3 gap-6 lg:gap-8 items-start">
        <div className="col-span-3 lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xl shadow-slate-900/10">
            <form className="flex-col w-full gap-6 flex" onSubmit={handleSubmit} noValidate>
              <div className="w-full flex flex-col gap-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="w-full">
                    <label
                      htmlFor="feedbackSector"
                      className="block text-sm font-medium text-slate-700"
                    >
                      {t("fields.sector")}
                      <span className="text-gray-500"> {t("fields.sectorOptional")}</span>
                    </label>
                    <Select
                      value={sectorId}
                      onValueChange={handleSectorChange}
                      disabled={sectorsLoading || isSubmitting}
                    >
                      <SelectTrigger id="feedbackSector" className="w-full h-12 mt-1">
                        <SelectValue placeholder={
                          sectorsLoading ? t("loading.sectors") : t("fields.sectorPlaceholder")
                        } />
                      </SelectTrigger>
                      <SelectContent>
                        {sectorsError ? (
                          <SelectItem value="error" disabled>
                            {t("error.sectors")}
                          </SelectItem>
                        ) : sectors.length === 0 ? (
                          <SelectItem value="empty" disabled>
                            {t("fields.noSectors")}
                          </SelectItem>
                        ) : (
                          sectors.map((sector) => (
                            <SelectItem
                              key={sector.sector_node_id}
                              value={sector.sector_node_id}
                            >
                              {localizedName(sector, locale)}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <Field
                    id="fullName"
                    label={<>{t("fields.fullName")}<span className="font-normal text-gray-500"> {t("fields.fullNameOptional")}</span></>}
                    error={errors.fullName}
                    labelClassName="text-slate-700"
                  >
                    <Input
                      type="text"
                      name="fullName"
                      autoComplete="name"
                      className="w-full h-12 rounded-md text-base sm:text-sm"
                      placeholder={t("fields.fullNamePlaceholder")}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        clearError("fullName");
                      }}
                      disabled={isSubmitting}
                    />
                  </Field>
                </div>
                <Field
                  id="feedbackDescription"
                  label={t("fields.feedbackDescription")}
                  required
                  error={errors.feedback}
                  labelClassName="text-slate-700"
                >
                  <TextArea
                    placeholder={t("fields.feedbackPlaceholder")}
                    rows={6}
                    maxLength={FEEDBACK_MAX}
                    className="w-full rounded-md text-base sm:text-sm focus:border-none"
                    value={feedbackDescription}
                    onChange={(val) => {
                      setFeedbackDescription(val);
                      clearError("feedback");
                    }}
                    disabled={isSubmitting}
                  />
                </Field>
                <fieldset
                  className="w-full"
                  aria-describedby={errors.rating ? "feedback-rating-message" : undefined}
                >
                  <legend className="flex items-center gap-1 text-sm font-medium text-slate-700 mb-2">
                    {t("fields.rating")}
                    <RequiredMark />
                  </legend>

                  <div className="flex flex-wrap items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => {
                          setRating(star);
                          clearError("rating");
                        }}
                        aria-label={`${star} / 5`}
                        aria-pressed={star <= rating}
                        // Lets focusFirstInvalid move focus to the rating when it is missing
                        aria-invalid={star === 1 && errors.rating ? true : undefined}
                        className={`flex h-12 w-12 items-center justify-center rounded-xl border transition-colors focus:outline-none focus:ring-2 focus:ring-golden-deep disabled:opacity-50
                          ${star <= rating ? "border-golden-bright bg-golden-dark/10" : "border-slate-300 bg-white hover:bg-slate-50"}`}
                        disabled={isSubmitting}
                      >
                        <Star
                          className={`h-6 w-6 transition-colors ${star <= rating
                            ? "fill-golden-deep text-golden-deep"
                            : "text-slate-300"
                            }`}
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-sm font-semibold text-golden-deep">
                      {rating > 0 ? `${rating} / 5` : ""}
                    </span>
                  </div>
                  {errors.rating ? (
                    <FieldMessage id="feedback-rating-message" message={errors.rating} className="mt-1.5" />
                  ) : (
                    <span className="mt-1 block text-sm text-gray-500">
                      {rating === 0 ? t("fields.selectRating") : ""}
                    </span>
                  )}
                </fieldset>
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-sm text-gray-600">{tCaptcha("hint")}</p>
                <CaptchaField ref={captchaRef} onChange={handleCaptchaChange} error={captchaError} />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-6 border-t border-slate-200">
                <Button
                  type="button"
                  onClick={handleCancel}
                  className="bg-white border border-slate-300 sm:min-w-32 hover:bg-slate-50 h-12 text-base text-slate-700 rounded-md disabled:opacity-70"
                  disabled={isSubmitting}
                  variant="outline"
                >
                  {t("actions.cancel")}
                </Button>
                <Button
                  type="submit"
                  className="bg-golden-deep sm:min-w-52 hover:bg-golden-deep/90 h-12 text-base text-white rounded-md shadow-md disabled:opacity-70"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? t("actions.submitting") : t("actions.submit")}
                </Button>
              </div>
            </form>
        </div>

        <aside className="col-span-3 lg:col-span-1 flex flex-col gap-4 lg:sticky lg:top-28">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">{t("aside.title")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t("aside.text")}</p>
            <Link
              href="/complaint"
              className="mt-3 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              {t("aside.cta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </aside>
      </div>
    </main>
    </>
  );
};

export default FeedbackPage;