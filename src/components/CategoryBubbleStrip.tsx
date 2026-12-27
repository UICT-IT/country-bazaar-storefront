"use client";

import React from "react";
import {
  LayoutGrid,
  Sprout,
  Beef,
  Croissant,
  Milk,
  ShoppingBasket,
  Coffee,
  Sparkles,
  Snowflake,
  Package,
  Flame,
  Apple,
  Wheat,
  Cookie,
  Wine,
  Home,
} from "lucide-react";

export interface CategoryStripItem {
  id?: number;
  name: string;
  productCount?: number;
}

interface CategoryBubbleStripProps {
  categories: Array<string | CategoryStripItem>;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  isLoading?: boolean;
}

interface StyleTheme {
  bg: string;
  iconColor: string;
  ring: string;
  icon: React.ReactNode;
}

const THEMES: StyleTheme[] = [
  {
    bg: "bg-neutral-50",
    iconColor: "text-black",
    ring: "ring-neutral-200",
    icon: <LayoutGrid className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-50",
    iconColor: "text-black",
    ring: "ring-neutral-200",
    icon: <Sprout className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-100",
    iconColor: "text-neutral-900",
    ring: "ring-neutral-300",
    icon: <Beef className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-50",
    iconColor: "text-neutral-800",
    ring: "ring-neutral-200",
    icon: <Croissant className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-100",
    iconColor: "text-black",
    ring: "ring-neutral-200",
    icon: <Milk className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-100",
    iconColor: "text-neutral-900",
    ring: "ring-neutral-300",
    icon: <ShoppingBasket className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-50",
    iconColor: "text-neutral-900",
    ring: "ring-neutral-200",
    icon: <Coffee className="w-7 h-7 stroke-[1.75]" />,
  },
  {
    bg: "bg-neutral-100",
    iconColor: "text-black",
    ring: "ring-neutral-200",
    icon: <Sparkles className="w-7 h-7 stroke-[1.75]" />,
  },
];

function getCategoryStyle(category: string, index: number): StyleTheme {
  const key = category.toLowerCase();

  if (key === "all") {
    return {
      bg: "bg-neutral-100",
      iconColor: "text-black",
      ring: "ring-neutral-300",
      icon: <LayoutGrid className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (
    key.includes("produce") ||
    key.includes("fruit") ||
    key.includes("veg") ||
    key.includes("fresh")
  ) {
    return {
      bg: "bg-neutral-50",
      iconColor: "text-black",
      ring: "ring-neutral-200",
      icon: key.includes("fruit") ? (
        <Apple className="w-7 h-7 stroke-[1.75]" />
      ) : (
        <Sprout className="w-7 h-7 stroke-[1.75]" />
      ),
    };
  }
  if (
    key.includes("meat") ||
    key.includes("butcher") ||
    key.includes("beef") ||
    key.includes("lamb") ||
    key.includes("poultry")
  ) {
    return {
      bg: "bg-neutral-100",
      iconColor: "text-neutral-900",
      ring: "ring-neutral-300",
      icon: <Beef className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (key.includes("bak") || key.includes("bread") || key.includes("pastry")) {
    return {
      bg: "bg-neutral-50",
      iconColor: "text-neutral-800",
      ring: "ring-neutral-200",
      icon: <Croissant className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (
    key.includes("dairy") ||
    key.includes("milk") ||
    key.includes("cheese") ||
    key.includes("egg")
  ) {
    return {
      bg: "bg-neutral-50",
      iconColor: "text-black",
      ring: "ring-neutral-200",
      icon: <Milk className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (
    key.includes("beverage") ||
    key.includes("drink") ||
    key.includes("coffee") ||
    key.includes("tea")
  ) {
    return {
      bg: "bg-neutral-100",
      iconColor: "text-neutral-900",
      ring: "ring-neutral-200",
      icon:
        key.includes("wine") || key.includes("juice") ? (
          <Wine className="w-7 h-7 stroke-[1.75]" />
        ) : (
          <Coffee className="w-7 h-7 stroke-[1.75]" />
        ),
    };
  }
  if (key.includes("frozen") || key.includes("cold") || key.includes("ice")) {
    return {
      bg: "bg-neutral-50",
      iconColor: "text-neutral-800",
      ring: "ring-neutral-200",
      icon: <Snowflake className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (
    key.includes("snack") ||
    key.includes("biscuit") ||
    key.includes("sweet") ||
    key.includes("chocolate")
  ) {
    return {
      bg: "bg-neutral-100",
      iconColor: "text-black",
      ring: "ring-neutral-200",
      icon: <Cookie className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (
    key.includes("grain") ||
    key.includes("flour") ||
    key.includes("rice") ||
    key.includes("spice")
  ) {
    return {
      bg: "bg-neutral-50",
      iconColor: "text-neutral-900",
      ring: "ring-neutral-200",
      icon:
        key.includes("spice") || key.includes("bbq") ? (
          <Flame className="w-7 h-7 stroke-[1.75]" />
        ) : (
          <Wheat className="w-7 h-7 stroke-[1.75]" />
        ),
    };
  }
  if (
    key.includes("clean") ||
    key.includes("home") ||
    key.includes("household")
  ) {
    return {
      bg: "bg-neutral-100",
      iconColor: "text-neutral-800",
      ring: "ring-neutral-300",
      icon: <Home className="w-7 h-7 stroke-[1.75]" />,
    };
  }
  if (key.includes("pantry") || key.includes("grocery")) {
    return {
      bg: "bg-neutral-100",
      iconColor: "text-black",
      ring: "ring-neutral-300",
      icon: <ShoppingBasket className="w-7 h-7 stroke-[1.75]" />,
    };
  }

  const fallback = THEMES[index % THEMES.length];
  return {
    ...fallback,
    icon: <Package className="w-7 h-7 stroke-[1.75]" />,
  };
}

export default function CategoryBubbleStrip({
  categories,
  selectedCategory,
  onSelectCategory,
  isLoading = false,
}: CategoryBubbleStripProps) {
  const scrollToGrid = () => {
    const gridEl = document.getElementById("products-grid");
    if (gridEl) {
      gridEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (!categories || categories.length === 0) return null;

  return (
    <section
      className={`bg-white border-b border-neutral-200 transition-opacity ${
        isLoading ? "opacity-70" : "opacity-100"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 py-5">
        <div className="flex items-start justify-center flex-wrap gap-6 sm:gap-8">
          {categories.map((catItem, idx) => {
            const cat = typeof catItem === "string" ? catItem : catItem.name;
            const count =
              typeof catItem === "string" ? undefined : catItem.productCount;
            const key =
              typeof catItem === "string" ? cat : `${catItem.id ?? cat}-${idx}`;
            const isSelected =
              selectedCategory.toLowerCase() === cat.toLowerCase();
            const theme = getCategoryStyle(cat, idx);

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onSelectCategory(cat);
                  scrollToGrid();
                }}
                className="group flex flex-col items-center gap-2.5 w-24 text-center cursor-pointer focus:outline-none"
              >
                <div
                  className={`w-[72px] h-[72px] rounded-full flex items-center justify-center transition-all duration-200 ${
                    isSelected
                      ? "bg-black text-white ring-2 ring-black scale-105 shadow-sm"
                      : `${theme.bg} ${theme.iconColor} ring-1 ${theme.ring} group-hover:scale-105 group-hover:bg-white group-hover:ring-black`
                  }`}
                >
                  {theme.icon}
                </div>
                <span
                  className={`text-xs leading-snug tracking-tight transition-colors line-clamp-2 ${
                    isSelected
                      ? "text-black font-bold"
                      : "text-neutral-700 font-medium group-hover:text-black"
                  }`}
                >
                  {cat}
                  {typeof count === "number" && count > 0 ? ` (${count})` : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
