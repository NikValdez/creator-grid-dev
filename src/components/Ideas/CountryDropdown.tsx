import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { countries } from "countries-list";
import getUnicodeFlagIcon from "country-flag-icons/unicode";

// Convert countries object to array and sort by name
const countryOptions = Object.entries(countries)
  .map(([code, country]) => ({
    value: code,
    label: country.name,
    flag: getUnicodeFlagIcon(code),
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

interface CountryDropdownProps {
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function CountryDropdown({ selected, onChange }: CountryDropdownProps) {
  const [countrySearch, setCountrySearch] = useState("");

  const filteredCountries = useMemo(() => {
    if (!countrySearch.trim()) return countryOptions;

    const searchLower = countrySearch.toLowerCase();
    return countryOptions.filter((country) =>
      country.label.toLowerCase().includes(searchLower),
    );
  }, [countrySearch]);

  const selectedCountryNames = selected
    .map((code) => {
      const country = countryOptions.find((c) => c.value === code);
      return country ? `${country.flag} ${country.label}` : null;
    })
    .filter(Boolean)
    .join(", ");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-full justify-between">
          <span className="truncate text-left">
            {selected.length === 0 ? "Select countries" : selectedCountryNames}
          </span>
          <Search className="ml-2 h-4 w-4 flex-shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[300px]">
        <div className="p-2">
          <Input
            placeholder="Search countries..."
            value={countrySearch}
            onChange={(e) => setCountrySearch(e.target.value)}
            className="h-8"
          />
        </div>
        <div className="max-h-[300px] overflow-y-auto">
          {filteredCountries.map((country) => (
            <DropdownMenuCheckboxItem
              key={country.value}
              checked={selected.includes(country.value)}
              onCheckedChange={(checked) => {
                onChange(
                  checked
                    ? [...selected, country.value]
                    : selected.filter((c) => c !== country.value),
                );
              }}
              className="flex items-center gap-2"
            >
              <span className="mr-1">{country.flag}</span>
              {country.label}
            </DropdownMenuCheckboxItem>
          ))}
          {filteredCountries.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-4">
              No countries found
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
