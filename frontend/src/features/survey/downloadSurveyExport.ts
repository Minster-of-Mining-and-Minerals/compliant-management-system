import { getSession } from "next-auth/react";
import { fetchWithTimeout, resolveApiBaseUrl } from "@/utils/apiUrl";

/**
 * Downloads a round's results as an Excel file. The file is a binary download
 * with the user's login token, so it goes through fetch rather than RTK Query.
 */
export async function downloadSurveyExport(
  roundId: string,
  options: { department?: string; format?: "xlsx" | "csv" | "json" } = {},
) {
  const session = await getSession();
  const params = new URLSearchParams();
  if (options.department) params.set("department", options.department);
  if (options.format && options.format !== "xlsx") params.set("format", options.format);
  const query = params.toString();

  const response = await fetchWithTimeout(
    `${resolveApiBaseUrl()}/surveys/rounds/${roundId}/export${query ? `?${query}` : ""}`,
    { headers: session?.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {} },
  );
  if (!response.ok) throw new Error(`Export failed (${response.status})`);

  const disposition = response.headers.get("content-disposition") || "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] || "survey-results.xlsx";
  const blob = await response.blob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
