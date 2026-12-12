import React from "react";
import { useTheme } from "@/theme/ThemeProvider";
import { CuratorDocuments } from "@/components/CuratorDocuments";
import { Screen } from "@/components/ui";

/** Your agreement with OrbAero (same list as Profile › Documents; trip documents are on each trip). */
export default function Documents() {
  useTheme();
  return (
    <Screen>
      <CuratorDocuments />
    </Screen>
  );
}
