import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Shared pinned-bottom pagination bar matching the Battery Chalan Register.
 */
export default function TablePaginationBar({
  totalItems = 0,
  currentPage = 1,
  pageSize = 50,
  pageSizeOptions = [25, 50, 100, 200],
  onPageChange,
  onPageSizeChange,
  scrollRef
}) {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalItems);

  const goToPage = (p) => {
    const next = Math.min(Math.max(1, p), totalPages);
    if (onPageChange) onPageChange(next);
    if (scrollRef?.current) scrollRef.current.scrollTop = 0;
  };

  const pageButtons = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageButtons.push(i);
  } else {
    pageButtons.push(1);
    if (safePage > 3) pageButtons.push('...');
    const winStart = Math.max(2, safePage - 1);
    const winEnd = Math.min(totalPages - 1, safePage + 1);
    for (let i = winStart; i <= winEnd; i++) pageButtons.push(i);
    if (safePage < totalPages - 2) pageButtons.push('...');
    pageButtons.push(totalPages);
  }

  return (
    <div className="shrink-0 px-3.5 py-2 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
      <div className="flex flex-wrap items-center gap-2 text-zinc-600">
        <span>
          <strong>{startIdx + 1}–{endIdx}</strong> of <strong>{totalItems.toLocaleString('en-IN')}</strong>
        </span>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 ml-1">
          <span>Rows:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              if (onPageSizeChange) onPageSizeChange(Number(e.target.value));
              if (scrollRef?.current) scrollRef.current.scrollTop = 0;
            }}
            className="bg-white border border-zinc-300 rounded-lg px-2 py-0.5 font-bold text-zinc-900 cursor-pointer focus:outline-none focus:border-zinc-900"
          >
            {pageSizeOptions.map(sz => (
              <option key={sz} value={sz}>{sz}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => goToPage(safePage - 1)}
          className="px-2.5 py-1 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-zinc-700 inline-flex items-center gap-0.5 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </button>

        {pageButtons.map((p, idx) =>
          p === '...' ? (
            <span key={`dots_${idx}`} className="px-1.5 text-zinc-400 font-bold">…</span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => goToPage(p)}
              className={`min-w-[28px] px-2 py-1 rounded-lg font-mono font-bold text-[11px] border cursor-pointer transition ${
                p === safePage
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-200'
              }`}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => goToPage(safePage + 1)}
          className="px-2.5 py-1 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-zinc-700 inline-flex items-center gap-0.5 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
