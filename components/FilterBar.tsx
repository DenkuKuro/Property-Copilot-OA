import type { City, PropertyFilter, PropertyType } from "@/lib/types";

const PROPERTY_TYPES: PropertyType[] = ["apartment", "condo", "house", "townhouse"];
const CITIES: City[] = ["Vancouver", "Richmond", "Burnaby", "Surrey"];

type FilterBarProps = {
  value: PropertyFilter;
  onChange: (next: PropertyFilter) => void;
};

/** Small reusable labelled dropdown. "Any" clears the field (undefined). */
function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string | undefined) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
      {label}
      <select
        className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:border-gray-500 focus:outline-none"
        value={value}
        onChange={(event) => onChange(event.target.value === "" ? undefined : event.target.value)}
      >
        <option value="">Any</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Small reusable labelled number input. Empty clears the field (undefined). */
function NumberField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: number | undefined;
  placeholder: string;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step={100}
        placeholder={placeholder}
        className="w-28 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:border-gray-500 focus:outline-none"
        value={value ?? ""}
        onChange={(event) =>
          onChange(event.target.value === "" ? undefined : Number(event.target.value))
        }
      />
    </label>
  );
}

const minOptions = (max: number) =>
  Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: `${i + 1}+` }));

/**
 * Filter controls for the browse page. Purely presentational: it renders the
 * current `value` and reports edits through `onChange`. Filters compose — every
 * set field narrows the results — and "Reset" clears them all.
 */
export function FilterBar({ value, onChange }: FilterBarProps) {
  const set = (patch: Partial<PropertyFilter>) => onChange({ ...value, ...patch });
  const hasActive = Object.values(value).some((v) => v !== undefined);

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
      <NumberField
        label="Min rent"
        value={value.minRent}
        placeholder="$ min"
        onChange={(minRent) => set({ minRent })}
      />
      <NumberField
        label="Max rent"
        value={value.maxRent}
        placeholder="$ max"
        onChange={(maxRent) => set({ maxRent })}
      />
      <Select
        label="Bedrooms"
        value={value.bedrooms ? String(value.bedrooms) : ""}
        options={minOptions(4)}
        onChange={(v) => set({ bedrooms: v ? Number(v) : undefined })}
      />
      <Select
        label="Bathrooms"
        value={value.bathrooms ? String(value.bathrooms) : ""}
        options={minOptions(3)}
        onChange={(v) => set({ bathrooms: v ? Number(v) : undefined })}
      />
      <Select
        label="Property type"
        value={value.propertyType ?? ""}
        options={PROPERTY_TYPES.map((t) => ({ value: t, label: t }))}
        onChange={(v) => set({ propertyType: v as PropertyType | undefined })}
      />
      <Select
        label="City"
        value={value.city ?? ""}
        options={CITIES.map((c) => ({ value: c, label: c }))}
        onChange={(v) => set({ city: v as City | undefined })}
      />
      <button
        type="button"
        onClick={() => onChange({})}
        disabled={!hasActive}
        className="ml-auto rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 transition hover:border-gray-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Reset
      </button>
    </div>
  );
}
