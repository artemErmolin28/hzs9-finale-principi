import type { LucideIcon } from "lucide-react";
import { Atom, Calculator, Code2, Dumbbell, Languages, Music, Palette, PenTool } from "lucide-react";

export type Category = {
  id: string;
  label: string;
  icon: LucideIcon;
  iconClass: string;
  subtags: string[];
};

export const CATEGORIES: Category[] = [
  { id: "programiranje", label: "Programiranje", icon: Code2, iconClass: "text-primary", subtags: ["Web, Python, algoritmi"] },
  { id: "matematika", label: "Matematika", icon: Calculator, iconClass: "text-steel", subtags: ["Analiza, algebra, takmičenja"] },
  { id: "nauka", label: "Prirodne nauke", icon: Atom, iconClass: "text-emerald-600", subtags: ["Fizika, hemija, biologija"] },
  { id: "jezici", label: "Jezici", icon: Languages, iconClass: "text-orange-600", subtags: ["Engleski, nemački, španski"] },
  { id: "dizajn", label: "Dizajn", icon: PenTool, iconClass: "text-violet-600", subtags: ["Figma, UI/UX, grafika"] },
  { id: "umetnost", label: "Umetnost", icon: Palette, iconClass: "text-pink-600", subtags: ["Crtanje, slikanje, foto"] },
  { id: "muzika", label: "Muzika", icon: Music, iconClass: "text-amber-600", subtags: ["Gitara, klavir, produkcija"] },
  { id: "sport", label: "Sport", icon: Dumbbell, iconClass: "text-red-600", subtags: ["Trening, ishrana, taktika"] },
];
