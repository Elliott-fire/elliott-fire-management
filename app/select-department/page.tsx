"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";

type Department = { id: string; name: string; role?: string | null };

export default function SelectDepartmentPage() {
  const router = useRouter();
  const { session, isLoading, refreshSession } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isLoading) return;
    if (!session) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/auth/set-active-department", {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.ok || !Array.isArray(result.departments)) {
          throw new Error(result?.error || "Unable to load your departments.");
        }
        if (cancelled) return;
        const options = result.departments as Department[];
        setDepartments(options);
        const administratorDepartments = options.filter(
          (option) => option.role?.toLowerCase() === "administrator" || option.role?.toLowerCase() === "admin",
        );
        // Auto-open only when there is exactly one administrator department.
        // If the account has multiple administrator memberships, require an explicit choice.
        if (options.length === 1) {
          await chooseDepartment(options[0].id);
        } else if (administratorDepartments.length === 1) {
          await chooseDepartment(administratorDepartments[0].id);
        } else if (options.length === 0) {
          setError("No active department access was found for this login.");
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load your departments.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
    // chooseDepartment is intentionally defined below and uses stable dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, session, router]);

  async function chooseDepartment(departmentId: string) {
    if (!departmentId || savingId) return;
    setSavingId(departmentId);
    setError("");
    try {
      const response = await fetch("/api/auth/set-active-department", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ departmentId }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.error || "Unable to select department.");

      const confirmationResponse = await fetch("/api/auth/current-member", {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      const confirmation = await confirmationResponse.json().catch(() => null);
      if (!confirmationResponse.ok || confirmation?.ok !== true ||
          confirmation?.department?.id !== departmentId ||
          confirmation?.member?.department_id !== departmentId) {
        throw new Error("Department access could not be verified. Please sign in again.");
      }

      await refreshSession();
      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      router.replace(isMobile ? "/mobile" : "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to select department.");
      setSavingId("");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#070708] px-5 py-10 text-white">
      <section className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111111] p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
            <Building2 className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold">Select your department</h1>
            <p className="mt-1 text-sm text-white/55">Choose the department you are signing in to.</p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-white/65">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your department access...
          </div>
        ) : departments.length > 1 ? (
          <div className="space-y-3">
            {departments.map((department) => (
              <button
                key={department.id}
                type="button"
                disabled={Boolean(savingId)}
                onClick={() => void chooseDepartment(department.id)}
                className="flex min-h-14 w-full items-center justify-between rounded-xl border border-white/10 bg-[#191919] px-4 text-left font-semibold transition hover:border-red-500 hover:bg-[#211314] disabled:opacity-60"
              >
                <span>{department.name}</span>
                {savingId === department.id ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              </button>
            ))}
          </div>
        ) : null}

        {error ? <p role="alert" className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}
        <button type="button" onClick={() => router.replace("/login")} className="mt-6 text-sm text-white/50 underline hover:text-white">
          Sign out and return to login
        </button>
      </section>
    </main>
  );
}
