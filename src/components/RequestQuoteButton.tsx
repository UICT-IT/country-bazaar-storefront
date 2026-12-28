"use client";

import React, { useState } from "react";

interface RequestQuoteButtonProps {
  orderRef?: string;
}

export default function RequestQuoteButton({
  orderRef,
}: RequestQuoteButtonProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteRef, setQuoteRef] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/quotes/odoo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderRef,
          customerName: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          note: note.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not create Odoo quotation.");
        return;
      }

      setQuoteRef(data?.quoteName || data?.orderId || "Created");
      setOpen(false);
    } catch {
      setError("Network error while sending quotation request.");
    } finally {
      setSubmitting(false);
    }
  }

  if (quoteRef) {
    return (
      <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left text-xs text-emerald-950">
        <p className="font-bold">Quotation sent to Odoo (no payment taken)</p>
        <p className="mt-0.5 font-mono">Reference: {quoteRef}</p>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-lg border border-neutral-900 bg-white px-5 py-2.5 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-100 sm:w-auto cursor-pointer"
      >
        Request Quote
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-left"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold uppercase tracking-wide text-neutral-900">
          Odoo Quotation Request (No Charge)
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-neutral-500 hover:text-black cursor-pointer"
        >
          Close
        </button>
      </div>

      <input
        type="text"
        required
        placeholder="Full name or company"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-black focus:border-black focus:outline-none"
      />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <input
          type="email"
          required
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-black focus:border-black focus:outline-none"
        />
        <input
          type="tel"
          placeholder="Phone (optional)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-black focus:border-black focus:outline-none"
        />
      </div>

      <textarea
        rows={2}
        placeholder="Notes / delivery details (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-black focus:border-black focus:outline-none"
      />

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
      >
        {submitting ? "Sending to Odoo..." : "Submit Quote Request"}
      </button>
    </form>
  );
}
