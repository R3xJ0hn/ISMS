"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Mail, Pencil, Send } from "lucide-react";
import type {
  AdmissionIdentityInput,
  AdmissionRecoveryResult,
} from "@/lib/types/admission";
import { validateEmail } from "@/lib/validation";
import { recoverAdmissionRecord } from "../actions";

export default function ExistingAdmissionStep({
  identity,
  onEdit,
  onPendingChange,
}: {
  identity: AdmissionIdentityInput;
  onEdit: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AdmissionRecoveryResult | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (result?.success) heading.current?.focus({ preventScroll: true });
  }, [result]);

  async function continueWithEmail() {
    if (inFlight.current || result?.success) return;
    const address = email.trim();
    if (address.length > 320 || !validateEmail(address)) {
      setError("Enter a valid email address.");
      return;
    }
    inFlight.current = true;
    setPending(true);
    onPendingChange(true);
    setError("");
    try {
      const response = await recoverAdmissionRecord({
        ...identity,
        email: address,
      });
      if (!mounted.current) return;
      if (!response.success) {
        setError(
          response.message ||
            "We could not check your email right now. Please try again.",
        );
        return;
      }
      setResult(response);
      if (response.kind === "forgot-password") router.push("/forgot-password");
    } catch {
      if (mounted.current)
        setError("We could not check your email right now. Please try again.");
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setPending(false);
        onPendingChange(false);
      }
    }
  }

  const successful = result?.success === true;
  return (
    <section
      className="mx-auto max-w-2xl space-y-5"
      aria-label="Existing admission record"
      aria-busy={pending}
    >
      <div
        className={`rounded-lg border p-4 sm:p-6 ${successful ? "border-emerald-200 bg-emerald-50/60" : "border-violet-200 bg-violet-50/50"}`}
      >
        <span
          className={`mb-4 flex size-11 items-center justify-center rounded-xl ${successful ? "bg-emerald-100 text-emerald-700" : "bg-violet-100 text-violet-700"}`}
        >
          {successful ? (
            <Check className="size-5" aria-hidden="true" />
          ) : (
            <Mail className="size-5" aria-hidden="true" />
          )}
        </span>
        <h3
          ref={heading}
          tabIndex={-1}
          className="text-xl font-semibold leading-7 text-gray-950 outline-none"
        >
          {successful
            ? result.kind === "forgot-password"
              ? "Continue to Forgot password"
              : "Check your email"
            : "It looks like you already have an admission record"}
        </h3>
        <p className="mt-3 text-sm leading-6 text-gray-700">
          {successful
            ? result.message
            : "Your student details match a record already saved by the school. Enter the email address used for that record so we can help you continue without another application."}
        </p>
        {successful && result.kind !== "forgot-password" && (
          <p className="mt-3 text-sm leading-6 text-gray-600">
            Check your inbox and spam or junk folder for the message.
          </p>
        )}
        {successful && result.kind === "forgot-password" && (
          <Link
            href="/forgot-password"
            className="mt-4 inline-flex min-h-11 items-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            Open Forgot password
          </Link>
        )}
      </div>
      {!successful && (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="admission-recovery-email"
              className="text-sm font-semibold text-gray-900"
            >
              Email address on your record
            </label>
            <input
              id="admission-recovery-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              disabled={pending}
              placeholder="name@example.com"
              maxLength={320}
              aria-invalid={Boolean(error)}
              aria-describedby="admission-recovery-help admission-recovery-error"
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void continueWithEmail();
                }
              }}
              className="mt-2 h-12 w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 text-base text-gray-950 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
            />
            <p
              id="admission-recovery-help"
              className="mt-2 text-xs leading-5 text-gray-600"
            >
              Use the email you provided to the school. If it has changed or you
              cannot access it, contact the registrar.
            </p>
            <p
              id="admission-recovery-error"
              role={error ? "alert" : undefined}
              className="mt-2 text-sm font-medium text-red-700"
            >
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void continueWithEmail()}
            disabled={pending || !email.trim()}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <Send className="size-4" aria-hidden="true" />
            {pending ? "Checking your record…" : "Continue with this email"}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={onEdit}
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-semibold text-gray-700 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
      >
        <Pencil className="size-4" aria-hidden="true" />
        Edit student information
      </button>
    </section>
  );
}
