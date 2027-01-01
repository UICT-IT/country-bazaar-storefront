"use client";

import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface SlideItem {
  id: number;
  image: string;
  alt: string;
  targetCategory: string;
}

const SLIDES: SlideItem[] = [
  {
    id: 1,
    image: "/slide-1.jpeg",
    alt: "Damaqua Natural Spring Water",
    targetCategory: "Beverages",
  },
  {
    id: 2,
    image: "/slide-2.jpeg",
    alt: "Balsari Extra Virgin Olive Oil 5L - 4 FOR R3,499",
    targetCategory: "Oils & Vinegars",
  },
  {
    id: 3,
    image: "/slide-3.jpeg",
    alt: "Öncü Mild Pepper Paste 1650g - 3 FOR R299",
    targetCategory: "Canned & Preserved Foods",
  },
];

interface HeroCarouselProps {
  categories: string[];
  onSelectCategory: (cat: string) => void;
}

export default function HeroCarousel({
  categories,
  onSelectCategory,
}: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  const prevSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  };

  const nextSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % SLIDES.length);
  };

  const handleSlideClick = (slide: SlideItem) => {
    const matched = categories.find(
      (c) => c.toLowerCase() === slide.targetCategory.toLowerCase(),
    );
    onSelectCategory(matched || slide.targetCategory);

    const gridEl = document.getElementById("products-grid");
    if (gridEl) {
      gridEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const currentSlide = SLIDES[activeIndex];
  const hasImage = !failedImages[currentSlide.id];

  return (
    <section className="max-w-7xl mx-auto px-4 pt-4 pb-2">
      <div
        onClick={() => handleSlideClick(currentSlide)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleSlideClick(currentSlide);
          }
        }}
        className="relative h-[260px] sm:h-[360px] md:h-[420px] rounded-2xl overflow-hidden shadow-md border border-neutral-200/80 bg-neutral-900 cursor-pointer group"
      >
        {hasImage && (
          <img
            src={currentSlide.image}
            alt={currentSlide.alt}
            onError={() =>
              setFailedImages((prev) => ({ ...prev, [currentSlide.id]: true }))
            }
            className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.01]"
          />
        )}

        <button
          type="button"
          onClick={prevSlide}
          aria-label="Previous slide"
          className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-neutral-900 shadow-md flex items-center justify-center transition cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={nextSlide}
          aria-label="Next slide"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-neutral-900 shadow-md flex items-center justify-center transition cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/30 backdrop-blur-2xs px-3 py-1.5 rounded-full"
        >
          {SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                idx === activeIndex
                  ? "w-7 bg-white"
                  : "w-2.5 bg-white/50 hover:bg-white/80"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
