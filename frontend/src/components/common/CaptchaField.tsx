"use client";

import "altcha/types/react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { resolveApiBaseUrl } from "@/utils/apiUrl";
import { FieldMessage } from "@/components/ui/field";

/**
 * Self-hosted "I am not a robot" check (ALTCHA) for public forms.
 * The browser solves a small puzzle (about 1–2 seconds) and the result is a
 * one-time token that the form sends to the server with its data.
 */

export interface CaptchaFieldHandle {
  /** Clears the check so a fresh token is required (each token works once). */
  reset: () => void;
}

interface CaptchaFieldProps {
  /** Called with the token when verified, or null when it is cleared or expires. */
  onChange: (token: string | null) => void;
  className?: string;
  /** Validation message shown under the check (e.g. not completed, or rejected by the server) */
  error?: string;
  /** Override the error text style (e.g. lighter red on dark backgrounds) */
  errorClassName?: string;
}

type AltchaElement = HTMLElement & {
  reset?: () => void;
  configure?: (config: Record<string, unknown>) => Promise<void>;
};

type StateChangeDetail = { state: string; payload?: string };

/**
 * Sent in place of a token when the server has the check turned off
 * (CAPTCHA_ENABLED=false). The server only accepts forms without a real token
 * while the switch is off, so this cannot bypass an enabled check.
 */
const CAPTCHA_OFF_TOKEN = "captcha-disabled";

const CaptchaField = forwardRef<CaptchaFieldHandle, CaptchaFieldProps>(
  ({ onChange, className, error, errorClassName }, ref) => {
    const locale = useLocale();
    const widgetRef = useRef<AltchaElement | null>(null);
    const onChangeRef = useRef(onChange);
    const [loaded, setLoaded] = useState(false);
    const [challengeUrl, setChallengeUrl] = useState("");
    // null until the server says whether the check is on; if it cannot be asked, it stays on
    const [enabled, setEnabled] = useState<boolean | null>(null);

    onChangeRef.current = onChange;

    // The widget is a browser-only web component, so load it on the client.
    useEffect(() => {
      let cancelled = false;
      const apiBase = resolveApiBaseUrl();
      setChallengeUrl(`${apiBase}/captcha/challenge`);
      (async () => {
        let isOn = true;
        try {
          const response = await fetch(`${apiBase}/captcha/config`, { cache: "no-store" });
          if (response.ok) isOn = (await response.json())?.enabled !== false;
        } catch {
          // Server not reachable: keep the check on
        }
        if (cancelled) return;
        if (!isOn) {
          setEnabled(false);
          onChangeRef.current(CAPTCHA_OFF_TOKEN);
          return;
        }
        setEnabled(true);
        await import("altcha");
        await Promise.all([import("altcha/i18n/en"), import("altcha/i18n/am")]);
        if (!cancelled) setLoaded(true);
      })();
      return () => {
        cancelled = true;
      };
    }, []);

    useEffect(() => {
      const el = widgetRef.current;
      if (!el || !loaded) return;

      const handleState = (event: Event) => {
        const { state, payload } = (event as CustomEvent<StateChangeDetail>).detail || {};
        onChangeRef.current(state === "verified" && payload ? payload : null);
      };

      el.addEventListener("statechange", handleState);
      return () => el.removeEventListener("statechange", handleState);
    }, [loaded]);

    useImperativeHandle(ref, () => ({
      reset: () => {
        if (enabled === false) {
          onChangeRef.current(CAPTCHA_OFF_TOKEN);
          return;
        }
        widgetRef.current?.reset?.();
        onChangeRef.current(null);
      },
    }));

    // Turned off on the server: nothing to show, the form can be sent as is
    if (enabled === false) return null;

    if (!loaded || !challengeUrl) {
      return (
        <div
          className={`h-[58px] w-full max-w-[300px] animate-pulse rounded-md border bg-muted ${className ?? ""}`}
          aria-hidden
        />
      );
    }

    return (
      <div className={className}>
        {/* Focus target for focusFirstInvalid: the widget's own checkbox is inside a shadow root */}
        <div
          tabIndex={-1}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "captcha-message" : undefined}
          className="w-fit rounded-md outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
        >
        <altcha-widget
          ref={widgetRef}
          challenge={challengeUrl}
          language={locale === "am" ? "am" : "en"}
          name="altcha"
          configuration={JSON.stringify({ hideFooter: true, hideLogo: true })}
          style={{
            "--altcha-max-width": "300px",
            "--altcha-border-radius": "6px",
            "--altcha-color-primary": "hsl(var(--primary))",
            "--altcha-color-base": "hsl(var(--background))",
            "--altcha-color-base-content": "hsl(var(--foreground))",
            "--altcha-border-color": "hsl(var(--border))",
            "--altcha-color-error": "hsl(var(--destructive))",
          } as React.CSSProperties}
        />
        </div>
        <FieldMessage id="captcha-message" message={error} className={errorClassName ?? "mt-1.5"} />
      </div>
    );
  },
);

CaptchaField.displayName = "CaptchaField";

export default CaptchaField;
