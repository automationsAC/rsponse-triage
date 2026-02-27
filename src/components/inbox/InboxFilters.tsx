import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Search, ArrowUpDown, Loader2 } from "lucide-react";

interface Campaign {
  id: string;
  name: string;
}

interface Analyst {
  id: string;
  full_name: string | null;
  email: string;
}

interface InboxFiltersProps {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  debouncedSearchQuery: string;
  isSearching: boolean;
  isSearchActive: boolean;
  searchResultsCount?: number;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  campaignFilter: string;
  setCampaignFilter: (value: string) => void;
  analystFilter: string;
  setAnalystFilter: (value: string) => void;
  sortOrder: "newest" | "oldest";
  setSortOrder: (value: "newest" | "oldest") => void;
  dateFrom: Date | undefined;
  setDateFrom: (value: Date | undefined) => void;
  dateTo: Date | undefined;
  setDateTo: (value: Date | undefined) => void;
  campaigns: Campaign[];
  analysts: Analyst[];
}

export function InboxFilters({
  searchQuery,
  setSearchQuery,
  debouncedSearchQuery,
  isSearching,
  isSearchActive,
  searchResultsCount,
  statusFilter,
  setStatusFilter,
  campaignFilter,
  setCampaignFilter,
  analystFilter,
  setAnalystFilter,
  sortOrder,
  setSortOrder,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  campaigns,
  analysts,
}: InboxFiltersProps) {
  const hasActiveFilters = searchQuery || statusFilter !== "all" || campaignFilter !== "all" || dateFrom || dateTo || sortOrder !== "newest";

  const handleClearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCampaignFilter("all");
    setDateFrom(undefined);
    setDateTo(undefined);
    setSortOrder("newest");
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by email, company, name, subject, or property..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 pr-10"
          />
          {(searchQuery !== debouncedSearchQuery || isSearching) && (
            <Loader2 className="absolute right-3 top-3 h-4 w-4 text-primary animate-spin" />
          )}
          {isSearchActive && !isSearching && searchResultsCount !== undefined && (
            <span className="absolute right-3 top-3 text-xs text-muted-foreground">
              {searchResultsCount} results
            </span>
          )}
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="new">Not Handled Yet</SelectItem>
            <SelectItem value="assigned">Assigned</SelectItem>
            <SelectItem value="handled_by_me">Handled by Me</SelectItem>
            <SelectItem value="sent_to_sales">Handled by Sales</SelectItem>
            <SelectItem value="sales">Sales</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="autoresponder">Autoresponders</SelectItem>
            <SelectItem value="done">Not Interested</SelectItem>
            <SelectItem value="skipped">Skipped</SelectItem>
          </SelectContent>
        </Select>
        <Select value={campaignFilter} onValueChange={setCampaignFilter}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Filter by campaign" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Campaigns</SelectItem>
            {campaigns.map(campaign => (
              <SelectItem key={campaign.id} value={campaign.name}>{campaign.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={analystFilter} onValueChange={setAnalystFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Filter by analyst" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Analysts</SelectItem>
            {analysts.map(analyst => (
              <SelectItem key={analyst.id} value={analyst.id}>
                {analyst.full_name || analyst.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          onClick={() => setSortOrder(sortOrder === "newest" ? "oldest" : "newest")}
        >
          <ArrowUpDown className="h-4 w-4 mr-2" />
          {sortOrder === "newest" ? "Newest First" : "Oldest First"}
        </Button>
      </div>

      {/* Date Range Filter */}
      <div className="flex gap-4 items-center">
        <span className="text-sm font-medium">Date Range:</span>
        <DateRangePicker
          dateFrom={dateFrom}
          dateTo={dateTo}
          onRangeChange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
          }}
          placeholder="Select date range"
          className="w-[280px]"
        />

        {/* Clear Filters Button */}
        {hasActiveFilters && (
          <Button variant="ghost" onClick={handleClearFilters}>
            Clear All Filters
          </Button>
        )}
      </div>
    </div>
  );
}
