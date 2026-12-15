import {
  BedDouble,
  Car,
  Flame,
  MountainSnow,
  Package,
  ShoppingBag,
  Ticket,
  Utensils
} from "lucide-react";
import type { ExpenseCategory } from "../types/trip";

export function CategoryIcon({
  category,
  className = "h-4 w-4"
}: {
  category: ExpenseCategory;
  className?: string;
}) {
  switch (category) {
    case "Travel & 4x4":
      return <Car className={className} />;
    case "Stays & Homestays":
      return <BedDouble className={className} />;
    case "Food & Cafes":
      return <Utensils className={className} />;
    case "Permits & Entry":
      return <Ticket className={className} />;
    case "Winter Gear & Rentals":
      return <MountainSnow className={className} />;
    case "Heaters & Essentials":
      return <Flame className={className} />;
    case "Shopping & Souvenirs":
      return <ShoppingBag className={className} />;
    case "Misc":
    default:
      return <Package className={className} />;
  }
}
