"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, type CompanyMembership, type CompanyPermission } from "./api";
import { errorText } from "./appText";
import { useLocale } from "./language-context";

const STORAGE_KEY = "arqau-company";

interface CompanyContextValue {
  companies: CompanyMembership[];
  current: CompanyMembership | null;
  select: (employerId: string) => void;
  /** Reads the caller's companies and rights again. The server decides; this only follows. */
  reload: () => Promise<CompanyMembership | null>;
}

const CompanyContext = createContext<CompanyContextValue | null>(null);

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const [companies, setCompanies] = useState<CompanyMembership[]>([]);
  const [selected, setSelected] = useState("");

  const reload = useCallback(async () => {
    const list = await api.company.memberships();
    setCompanies(list);
    const saved = selected || localStorage.getItem(STORAGE_KEY);
    return list.find((item) => item.employer.id === saved) ?? list[0] ?? null;
  }, [selected]);

  const select = useCallback((employerId: string) => {
    localStorage.setItem(STORAGE_KEY, employerId);
    setSelected(employerId);
  }, []);

  const value = useMemo(() => {
    const saved = selected || (typeof window === "undefined" ? "" : localStorage.getItem(STORAGE_KEY));
    return { companies, current: companies.find((item) => item.employer.id === saved) ?? companies[0] ?? null, select, reload };
  }, [companies, selected, select, reload]);
  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>;
}

/** null outside the company area. */
export function useCompanies() {
  return useContext(CompanyContext);
}

/** The current company, and whatever the page needs from it. */
export function useCompany<T>(read: (membership: CompanyMembership) => Promise<T>) {
  const locale = useLocale();
  const context = useCompanies();
  if (!context) throw new Error("useCompany must be used within CompanyProvider");
  const { reload, current } = context;
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const membership = await reload();
      const next = membership ? await read(membership) : null;
      // An answer for the company or month chosen before must not replace a newer one.
      if (turn !== latest.current) return;
      setData(next);
      setError("");
    } catch (e) {
      if (turn === latest.current) setError(errorText(e, locale));
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  }, [read, reload, locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const can = (permission: CompanyPermission) => !!current?.permissions.includes(permission);
  return { membership: current, company: current?.employer ?? null, can, data, loading, error, load };
}
