"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useResetUserPasswordMutation } from "@/redux/api/userApi";
import type { User } from "@/redux/types/user";

export function ResetPasswordDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const t = useTranslations("AdminPasswordReset");
  const [resetPassword, { isLoading }] = useResetUserPasswordMutation();

  async function confirm() {
    if (!user || isLoading) return;
    try {
      const result = await resetPassword(user.user_id).unwrap();
      if (result.email_delivered) toast.success(t("sent"));
      else toast.warning(t("deliveryFailed"), { duration: 10000 });
      onClose();
    } catch (error) {
      const failure = error as { data?: { message?: string } };
      toast.error(failure.data?.message || t("failed"));
    }
  }

  return (
    <Dialog open={!!user} onOpenChange={(open) => { if (!open && !isLoading) onClose(); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("forUser", { name: user?.full_name ?? "" })}</DialogTitle>
          <DialogDescription>
            {t("description", { email: user?.email ?? "" })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isLoading} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="button" variant="destructive" disabled={isLoading} onClick={confirm}>
            {isLoading ? t("resetting") : t("action")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
