import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/dashboard/primitives";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  width?: string;
};

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  emptyTitle = "No results",
  emptyMessage = "Try adjusting your search or filters.",
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  caption: string;
  emptyTitle?: string;
  emptyMessage?: string;
}) {
  if (rows.length === 0) {
    return <EmptyState icon={Search} message={emptyMessage} title={emptyTitle} />;
  }
  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {columns.map((column) => (
            <TableHead key={column.key} scope="col" style={column.width ? { width: column.width } : undefined}>
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={getRowId(row)}>
            {columns.map((column) => (
              <TableCell key={column.key}>{column.render(row)}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function TablePagination({
  page,
  totalPages,
  totalItems,
  itemLabel = "items",
  showSampleLabel = true,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  itemLabel?: string;
  showSampleLabel?: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-[10px] text-slate-500">
      <span>
        {totalItems === 0
          ? `0 ${itemLabel}`
          : `Page ${page} of ${Math.max(1, totalPages)} · ${totalItems} ${itemLabel}${showSampleLabel ? " · sample data" : ""}`}
      </span>
      <div aria-label="Pagination" className="flex items-center gap-1.5">
        <button
          aria-label="Previous page"
          className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[10px] text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          type="button"
        >
          Prev
        </button>
        {Array.from({ length: Math.max(1, totalPages) }, (_, index) => index + 1).map((value) => (
          <button
            aria-current={value === page ? "page" : undefined}
            aria-label={`Page ${value}`}
            className={cn(
              "h-7 min-w-7 rounded-md border px-1.5 text-[10px] transition-colors",
              value === page
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
            key={value}
            onClick={() => onPageChange(value)}
            type="button"
          >
            {value}
          </button>
        ))}
        <button
          aria-label="Next page"
          className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[10px] text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          type="button"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function TableSearch({
  value,
  onChange,
  placeholder = "Search…",
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
}) {
  return (
    <div className="relative min-w-[190px] flex-1 md:max-w-xs">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-500"
      />
      <input
        aria-label={label}
        className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type="search"
        value={value}
      />
    </div>
  );
}

export function paginate<T>(items: T[], page: number, pageSize = 6) {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    page: safePage,
    totalPages,
    totalItems: items.length,
    rows: items.slice((safePage - 1) * safePageSize, safePage * safePageSize),
  };
}
