"use client";

import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { login } from "@/actions/user";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AuthInputIcon,
  AuthShell,
  AuthSubmitButton,
  AuthTopButton,
  GemIcon,
  authErrorTextClass,
  authInputClass,
  authLabelClass,
} from "@/components/layout/AuthShell";
import { FieldMessage, RequiredMark, focusFirstInvalid } from "@/components/ui/field";
import { firstError, hasErrors, rules, type FormErrors } from "@/utils/validation";

export default function ExternalLogin() {
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { status, update } = useSession();

  const searchParams = useSearchParams();

  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  useEffect(() => {
    if (status === "authenticated") {
      router.push(callbackUrl);
    }
  }, [status, callbackUrl, router]);
  const [formData, setFormData] = useState({
    email: "",
    password: ""
  });
  const [errors, setErrors] = useState<FormErrors<"email" | "password">>({});

  const updateField = (field: "email" | "password", value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const nextErrors = {
      email: firstError(rules.required(formData.email, "Email is required"), rules.email(formData.email)),
      password: rules.required(formData.password, "Password is required"),
    };
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      focusFirstInvalid();
      return;
    }

    setIsLoading(true);
    setAuthError("");
    try {
      const result = await login(formData.email.trim(), formData.password);
      if (result?.error) {
        setAuthError(result.error);
      }

      if (result?.success) {
        const newSession: any = await update(); // Force session refresh
        const isFirstLogin = newSession?.user?.is_first_logged_in;

        if (isFirstLogin) {
          router.push("/change-password");
        } else {
          router.push(callbackUrl || "/dashboard");
        }
      }
    } catch {
      // Network or server failure: never leave the button stuck on "Logging in..."
      setAuthError("Could not reach the server. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      topAction={
        <AuthTopButton onClick={() => router.push("/")} icon={<ArrowLeftIcon />}>
          Back
        </AuthTopButton>
      }
    >
      <GemIcon className="hidden h-[42px] w-[42px] lg:block" />
      <h1 className="mt-3.5 text-3xl font-bold">Sign in</h1>
      <p className="mt-1 text-sm text-[#B6CBD8]">
        Welcome back · <span className="text-golden-bright">እንኳን ደህና መጡ</span>
      </p>

      {authError && (
        <div role="alert" className="mt-6 rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-sm text-red-100">
          {authError}
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-7 space-y-4">

        {/* Email */}
        <div>
          <label htmlFor="email" className={`${authLabelClass} flex items-center gap-1`}>
            Email <RequiredMark className="text-red-300" />
          </label>
          <div className="relative">
            <AuthInputIcon><MailIcon /></AuthInputIcon>
            <input
              id="email"
              type="email"
              autoComplete="email"
              aria-required
              aria-invalid={!!errors.email || undefined}
              aria-describedby={errors.email ? "email-message" : undefined}
              placeholder="example.xx@gov.et"
              value={formData.email}
              onChange={(e) => updateField("email", e.target.value)}
              className={authInputClass}
            />
          </div>
          <FieldMessage id="email-message" message={errors.email} className={authErrorTextClass} />
        </div>

        {/* Password */}
        <div>
          <label htmlFor="password" className={`${authLabelClass} flex items-center gap-1`}>
            Password <RequiredMark className="text-red-300" />
          </label>
          <div className="relative">
            <AuthInputIcon><LockIcon /></AuthInputIcon>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              aria-required
              aria-invalid={!!errors.password || undefined}
              aria-describedby={errors.password ? "password-message" : undefined}
              placeholder="Enter your password"
              value={formData.password}
              onChange={(e) => updateField("password", e.target.value)}
              className={`${authInputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#B6CBD8] transition-colors hover:text-white"
            >
              {showPassword ? (
                <EyeIcon className="h-5 w-5" />
              ) : (
                <EyeOffIcon className="h-5 w-5" />
              )}
            </button>
          </div>
          <FieldMessage id="password-message" message={errors.password} className={authErrorTextClass} />
        </div>

        {/* Forgot Password */}
        <div className="w-full text-right">
          <Link href="/forgot-password" data-test="forgot-password-link" className="text-[13px] font-semibold text-golden-bright hover:underline">
            Forgot password?
          </Link>
        </div>

        {/* Submit */}
        <AuthSubmitButton loading={isLoading} loadingText="Logging in..." className="!mt-6">
          Log in
          <ArrowRightIcon />
        </AuthSubmitButton>
      </form>

      <p className="mt-6 flex items-center gap-1.5 text-xs text-[#8FB0C4]">
        <ShieldCheckIcon className="h-4 w-4 text-golden-bright" />
        Secure access for Ministry staff only
      </p>
    </AuthShell>
  );
}
