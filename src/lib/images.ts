export const IMAGE_MAP: Record<string, string> = {
  hero: '/src/assets/images/hero_restro_desk_1798006159035.jpg',
  'butter-chicken': '/src/assets/images/dish_butter_chicken_1798006160256.jpg',
  'paneer-tikka': '/src/assets/images/dish_paneer_tikka_1798006159496.jpg',
  biryani: '/src/assets/images/dish_biryani_1798006159820.jpg',
  icon: '/src/assets/images/app_icon_restro_1798006161334.jpg',
};

export function getDishImageUrl(imageKey?: string): string | null {
  if (!imageKey) return null;
  return IMAGE_MAP[imageKey] ?? null;
}
