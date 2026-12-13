import { CustomAccountPreset } from '@domain/models/custom-account-preset';

export interface PresetCategoryGroup {
  readonly category: string;
  readonly presets: readonly CustomAccountPreset[];
}

export function groupPresetsByCategory(
  allPresets: readonly CustomAccountPreset[],
  searchText: string
): readonly PresetCategoryGroup[] {
  const query = searchText.trim().toLowerCase();
  const matching = query
    ? allPresets.filter(preset =>
        preset.label.toLowerCase().includes(query) || preset.category.toLowerCase().includes(query))
    : allPresets;

  const byCategory = new Map<string, CustomAccountPreset[]>();
  for (const preset of matching) {
    const group = byCategory.get(preset.category) ?? [];
    group.push(preset);
    byCategory.set(preset.category, group);
  }
  return Array.from(byCategory.entries()).map(([category, presets]) => ({ category, presets }));
}
