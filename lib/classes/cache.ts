import "server-only";

import { revalidatePath } from "next/cache";

export const rosterCacheTag = "class-roster-review";

/** Keep class lists, workspace tabs and grade views in sync after a write. */
export function refreshClassPages(id: bigint, change: "class" | "spreadsheet" | "visibility" | "enrollment") {
  const paths = [
    "/portal/classes", "/portal/my-classes", `/portal/my-classes/${id}`,
    "/portal/classroom", `/portal/classroom/${id}`, "/portal/grades", "/portal/to-dos",
  ];
  if (change !== "visibility") {
    paths.push(`/portal/classes/${id}`, `/portal/classes/${id}/edit`, "/portal/dashboard");
  }
  if (change === "class") paths.push("/portal/teachers");
  for (const path of paths) revalidatePath(path);
}
