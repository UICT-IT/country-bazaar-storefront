"use client";

import React from "react";

interface SiteFooterProps {
  onOpenCart: () => void;
  onOpenCheckout?: () => void;
  onResetFilters?: () => void;
}

const OPENING_HOURS = [
  { label: "Monday – Friday", hours: "08:00 – 19:00" },
  { label: "Saturday", hours: "08:00 – 18:00" },
  { label: "Sunday", hours: "08:30 – 16:00" },
  { label: "Public Holidays", hours: "08:30 – 16:00" },
];

function WhatsAppIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.82 14.05c-.24.68-1.4 1.3-1.93 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.15-.19-1.18-1.57-1.18-3 0-1.43.75-2.13 1.01-2.42.27-.29.59-.36.79-.36.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.58.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.45.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.15.27.1 1.71.81 2.01.95.29.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
    </svg>
  );
}

export default function SiteFooter({ onOpenCart }: SiteFooterProps) {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="mt-12 bg-white border-t border-neutral-200 text-neutral-700">
      {/* Main 4-Column Footer Area */}
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Contact */}
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-black tracking-tight">
                Contact
              </h3>
              <span className="block w-6 h-0.5 bg-black mt-1.5 rounded-full" />
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div>
                <p className="font-semibold text-black">Address</p>
                <p className="text-neutral-600 mt-0.5">
                  Midrand, Gauteng, South Africa
                </p>
              </div>

              <div>
                <p className="font-semibold text-black">Phone</p>
                <a
                  href="tel:+27835835600"
                  className="block text-neutral-600 hover:text-black transition mt-0.5 tabular-nums"
                >
                  +27 83 583 5600
                </a>
              </div>

              <div>
                <p className="font-semibold text-black">E-Mail</p>
                <a
                  href="mailto:info@countrybazaarsouthafrica.co.za"
                  className="block text-neutral-600 hover:text-black transition mt-0.5 break-all"
                >
                  info@countrybazaarsouthafrica.co.za
                </a>
              </div>
            </div>
          </div>

          {/* Column 2: My Order */}
          <div className="space-y-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-black tracking-tight">
                  My Order
                </h3>
                <span className="block w-6 h-0.5 bg-black mt-1.5 rounded-full" />
              </div>

              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={onOpenCart}
                    className="text-neutral-600 hover:text-black transition cursor-pointer"
                  >
                    My Basket
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Column 3: Corporate & WhatsApp Channel */}
          <div className="space-y-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-black tracking-tight">
                  Corporate
                </h3>
                <span className="block w-6 h-0.5 bg-black mt-1.5 rounded-full" />
              </div>

              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={scrollToTop}
                    className="text-neutral-600 hover:text-black transition cursor-pointer"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <a
                    href="tel:+27835835600"
                    className="text-neutral-600 hover:text-black transition"
                  >
                    Contact Us
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <h4 className="text-sm font-bold text-black tracking-tight">
                  WhatsApp Channel
                </h4>
                <span className="block w-6 h-0.5 bg-black mt-1.5 rounded-full" />
              </div>

              <a
                href="https://whatsapp.com/channel/0029Vb6C5TI3mFYFQfqOrv3f"
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-black bg-neutral-50 transition"
              >
                <WhatsAppIcon className="w-5 h-5 text-black group-hover:text-[#25D366] transition-colors shrink-0" />
                <div className="leading-tight">
                  <span className="block text-xs font-bold text-black">
                    WhatsApp
                  </span>
                  <span className="block text-[10px] text-neutral-600">
                    Chat With Us
                  </span>
                </div>
              </a>
            </div>
          </div>

          {/* Column 4: Opening Hours */}
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-black tracking-tight">
                Opening Hours
              </h3>
              <span className="block w-6 h-0.5 bg-black mt-1.5 rounded-full" />
            </div>

            <div className="space-y-2 text-xs">
              {OPENING_HOURS.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-2 items-center gap-2 py-0.5"
                >
                  <span className="font-semibold text-neutral-700 truncate">
                    {row.label}
                  </span>
                  <span className="text-neutral-500 tabular-nums text-right sm:text-left">
                    {row.hours}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div className="bg-black text-white">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <p className="font-semibold text-white">
            &copy; 2026 COUNTRY BAZAAR SOUTH AFRICA — ALL RIGHTS RESERVED
          </p>
        </div>
      </div>
    </footer>
  );
}
