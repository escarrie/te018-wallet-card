"use client";

import { createContext, useContext } from "react";
import type { ReaderUidFormat } from "@/lib/uid";

const ReaderConfigContext = createContext<ReaderUidFormat>("hex");

/** Expose au client le format UID du lecteur USB (READER_UID_FORMAT, lu côté serveur dans le layout). */
export function ReaderConfigProvider({ format, children }: { format: ReaderUidFormat; children: React.ReactNode }) {
  return <ReaderConfigContext.Provider value={format}>{children}</ReaderConfigContext.Provider>;
}

export function useReaderUidFormat(): ReaderUidFormat {
  return useContext(ReaderConfigContext);
}
