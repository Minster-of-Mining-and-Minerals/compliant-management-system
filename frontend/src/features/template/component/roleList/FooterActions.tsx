import React from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

interface FooterActionsProps {
  isLoading: boolean;
  isEditMode: boolean;
}

export const FooterActions: React.FC<FooterActionsProps> = ({
  isLoading,
  isEditMode,
}) => {
  const router = useRouter();

  return (
    <div className="dark:border-border border-t border-gray-200 p-6">
      <div className="flex items-center justify-end">
        <div className="flex items-center space-x-3">
          <Button
            type="button"
            variant="outline"
            className="min-w-[150px] text-primary text-base border-golden-dark10 bg-golden-metallic hover:bg-golden-dark30"
            onClick={() => router.push("/users/roles")}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isLoading}
            className="min-w-[150px] text-base bg-primary hover:bg-primary/90"
          >
            {isLoading ? (
              <>
                <div className="dark:border-border animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                {isEditMode ? "Updating..." : "Creating..."}
              </>
            ) : isEditMode ? (
              "Update"
            ) : (
              "Create"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};
