import {
  Apple,
  Beef,
  CupSoda,
  Drumstick,
  Egg,
  Milk,
  Nut,
  Soup,
  UtensilsCrossed,
  Wheat,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { FoodItem } from '../types/domain';

export type FoodVisualKey =
  | 'smoothie'
  | 'poultry'
  | 'egg'
  | 'dairy'
  | 'fruit'
  | 'grains'
  | 'soup'
  | 'nuts'
  | 'protein_dish'
  | 'meal';

export type FoodVisualMeta = {
  key: FoodVisualKey;
  label: string;
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  boxClassName: string;
  pillClassName: string;
};

const VISUAL_MAP: Record<FoodVisualKey, Omit<FoodVisualMeta, 'key'>> = {
  smoothie: {
    label: 'Sinh tố',
    Icon: CupSoda,
    boxClassName:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    pillClassName:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  poultry: {
    label: 'Đạm nạc',
    Icon: Drumstick,
    boxClassName:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    pillClassName:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  egg: {
    label: 'Trứng',
    Icon: Egg,
    boxClassName:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    pillClassName:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  dairy: {
    label: 'Sữa',
    Icon: Milk,
    boxClassName:
      'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    pillClassName:
      'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  fruit: {
    label: 'Trái cây',
    Icon: Apple,
    boxClassName:
      'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
    pillClassName:
      'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  grains: {
    label: 'Tinh bột',
    Icon: Wheat,
    boxClassName:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    pillClassName:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  soup: {
    label: 'Canh / Bún',
    Icon: Soup,
    boxClassName:
      'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    pillClassName:
      'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  },
  nuts: {
    label: 'Hạt / Bơ',
    Icon: Nut,
    boxClassName:
      'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    pillClassName:
      'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
  protein_dish: {
    label: 'Đạm xây cơ',
    Icon: Beef,
    boxClassName:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    pillClassName:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  meal: {
    label: 'Bữa ăn',
    Icon: UtensilsCrossed,
    boxClassName:
      'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
    pillClassName:
      'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
};

/** Resolves a vector icon, short Vietnamese label, and coordinated tint for any food item. */
export function getFoodVisual(food: FoodItem): FoodVisualMeta {
  const lower = food.name.toLowerCase();
  let key: FoodVisualKey;

  if (lower.includes('sinh tố') || lower.includes('whey')) {
    key = 'smoothie';
  } else if (lower.includes('hạt ') || lower.includes('bơ đậu phộng')) {
    key = 'nuts';
  } else if (lower.includes('sữa')) {
    key = 'dairy';
  } else if (lower.includes('chuối')) {
    key = 'fruit';
  } else if (lower.includes('trứng')) {
    key = 'egg';
  } else if (lower.includes('ức gà') || lower.includes('gà kho') || lower.includes('gà xé')) {
    key = 'poultry';
  } else if (
    food.homeCategory === 'soup_veg' ||
    lower.includes('canh ') ||
    lower.includes('phở') ||
    lower.includes('bún ') ||
    lower.includes('hủ tiếu') ||
    lower.includes('miến ') ||
    lower.includes('cháo ')
  ) {
    key = 'soup';
  } else if (
    lower.includes('yến mạch') ||
    lower.includes('bánh mì') ||
    lower.includes('bánh cuốn') ||
    lower.includes('cơm trắng') ||
    lower.includes('xôi ')
  ) {
    key = 'grains';
  } else if (food.role === 'protein') {
    key = 'protein_dish';
  } else if (food.role === 'carbs') {
    key = 'grains';
  } else {
    key = 'meal';
  }

  return {
    key,
    ...VISUAL_MAP[key],
  };
}
