"use client";

import { useCallback, useRef, useState } from "react";
import { AlertIcon, CheckIcon } from "./icons";

export interface ToastState {
  id: number;
  kind: "success" | "error";
  message: string;
}

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const push = useCallback((kind: ToastState["kind"], message: string) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), kind, message });
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  return { toast, push };
}

export function Toast({ toast }: { toast: ToastState | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          role="status"
          className="animate-fade-up flex items-center gap-2 rounded-md border border-line-strong bg-raised px-3.5 py-2 text-[13px] shadow-xl shadow-black/40"
        >
          {toast.kind === "success" ? (
            <CheckIcon className="text-ok" />
          ) : (
            <AlertIcon className="text-danger" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  );
}
