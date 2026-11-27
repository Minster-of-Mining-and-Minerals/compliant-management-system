"use client";

import { useState } from "react";
import { ChevronDown, Download, FileJson, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadSurveyExport } from "../../downloadSurveyExport";

interface ExportDropdownProps {
  roundId: string;
  department?: string;
  size?: "sm" | "default";
}

export default function ExportDropdown({
  roundId,
  department,
  size = "sm",
}: ExportDropdownProps) {
  const t = useTranslations("SurveyAdmin.actions");
  const [exporting, setExporting] = useState(false);

  const runExport = async (format: "xlsx" | "csv" | "json") => {
    setExporting(true);
    try {
      await downloadSurveyExport(roundId, { format, department });
    } catch {
      toast.error(`Could not generate ${format.toUpperCase()} export`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={exporting}
          className={size === "sm" ? "h-9 gap-1.5 px-3 text-xs" : "h-10 gap-1.5 px-4 text-sm"}
        >
          <Download aria-hidden className="h-3.5 w-3.5" />
          {exporting ? "..." : t("export")}
          <ChevronDown aria-hidden className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={() => runExport("xlsx")} className="gap-2 text-xs">
          <FileSpreadsheet className="dark:text-emerald-300 h-3.5 w-3.5 text-emerald-600" />
          {t("exportExcel")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => runExport("csv")} className="gap-2 text-xs">
          <FileText className="dark:text-sky-300 h-3.5 w-3.5 text-sky-600" />
          {t("exportCsv")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => runExport("json")} className="gap-2 text-xs">
          <FileJson className="dark:text-amber-300 h-3.5 w-3.5 text-amber-600" />
          {t("exportJson")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
