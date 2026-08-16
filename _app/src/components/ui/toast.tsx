"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState
} from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type ToastType = "success" | "error" | "info";

type Toast = {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
};

type ToastAction =
  | { type: "add"; toast: Toast }
  | { type: "remove"; id: string };

function reducer(state: Toast[], action: ToastAction): Toast[] {
  switch (action.type) {
    case "add":
      return [...state.slice(-2), action.toast]; // max 3
    case "remove":
      return state.filter((t) => t.id !== action.id);
    default:
      return state;
  }
}

type ToastContextValue = {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

let counter = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, dispatch] = useReducer(reducer, []);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const add = useCallback((type: ToastType, message: string) => {
    const id = `toast-${++counter}-${Date.now()}`;
    dispatch({ type: "add", toast: { id, type, message, duration: 3000 } });
  }, []);

  const success = useCallback((msg: string) => add("success", msg), [add]);
  const error = useCallback((msg: string) => add("error", msg), [add]);
  const info = useCallback((msg: string) => add("info", msg), [add]);
  // Stable reference: without useMemo this object is recreated every render,
  // so any consumer with [toast] in an effect dep would re-run on every toast.
  const value = useMemo<ToastContextValue>(
    () => ({ success, error, info }),
    [success, error, info]
  );

  const remove = useCallback(
    (id: string) => dispatch({ type: "remove", id }),
    []
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted && toasts.length > 0
        ? createPortal(
            <div className="fixed bottom-4 right-4 z-[10000] flex flex-col gap-2">
              {toasts.map((toast) => (
                <ToastItem key={toast.id} toast={toast} onRemove={remove} />
              ))}
            </div>,
            document.body
          )
        : null}
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onRemove
}: {
  toast: Toast;
  onRemove: (id: string) => void;
}) {
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    timerRef.current = setTimeout(() => onRemove(toast.id), toast.duration);
    return () => clearTimeout(timerRef.current);
  }, [toast.id, toast.duration, onRemove]);

  const icons = {
    success: <CheckCircle2 className="h-4 w-4 shrink-0" />,
    error: <AlertCircle className="h-4 w-4 shrink-0" />,
    info: <Info className="h-4 w-4 shrink-0" />
  };

  const styles = {
    success: "border-success/30 bg-emerald-50 text-emerald-900",
    error: "border-danger/30 bg-red-50 text-red-900",
    info: "border-info/30 bg-blue-50 text-blue-900"
  };

  return (
    <div
      role="alert"
      className={cn(
        "flex min-w-[260px] max-w-sm items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-soft animate-slide-in-right",
        styles[toast.type]
      )}
    >
      {icons[toast.type]}
      <span className="flex-1">{toast.message}</span>
      <button
        className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
        onClick={() => onRemove(toast.id)}
        aria-label="关闭"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
