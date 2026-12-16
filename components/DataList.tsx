'use client';

import React, { useEffect, useMemo, useState } from 'react';
import FitText from './FitText';
import { MetalButton } from './ui';
import { faNum } from '@/lib/format';
import { toEnDigits, toFaDigits } from '@/lib/jalali';

/**
 * DataList — قانون بند ۱۰ (STANDARDS-LISTS §۳):
 * ویژگی‌های اجباری هر جدول/لیست در سراسر برنامه:
 *   ۱. بازه شماره تا شماره یا بازه تاریخی بالای جدول + دکمه تایید (پیش‌فرض: کل داده‌ها)
 *   ۲. دکمه سرچ برای جستجوی بخشی از اطلاعات در همه فیلدها، در بازه انتخاب‌شده
 *   ۳. صفحه‌بندی قابل خاموش/روشن — پیش‌فرض روشن با ۱۰ ردیف؛ تعداد ردیف هر صفحه
 *      قابل تغییر (۲۰/۵۰/۱۰۰/۱۰۰۰ یا مقدار دلخواه) و به‌عنوان پیش‌فرض ذخیره می‌شود
 *   ۴. سورت هر ستون از هدر (a2z / z2a) با کلیک روی هدر
 *   ۵. سرچ هر ستون از هدر (کادر کوچک زیر هدر ستون)
 *   ۶. چک‌مارک هر ردیف برای انتخاب چندگانه (+ انتخاب همه نتایج فیلترشده)
 *   ۷. ردیف جمع در انتها: جمع ردیف‌های انتخاب‌شده؛ اگر چیزی انتخاب نشده بود،
 *      جمع کل ردیف‌های نمایش‌داده‌شده در بازه انتخابی
 *   ۸. همه متن/اعداد سلول‌ها shrink-to-fit هستند (FitText)
 */

export type DataCol<T> = {
  key: string;
  label: string;
  kind?: 'text' | 'num' | 'money' | 'date';
  /** ستون مالی/عددی: در ردیف جمع نمایش داده می‌شود */
  total?: boolean;
  width?: number | string;
  render?: (row: T) => React.ReactNode;
  /** مقدار خام برای سرچ/سورت/جمع — پیش‌فرض: row[key]؛ برای ستون‌های render دار حتماً بدهید */
  val?: (row: T) => string | number;
};

export type RangeDef<T> = {
  key: string;
  label: string;
  kind: 'num' | 'date';
  get: (row: T) => string | number;
};

type Props<T> = {
  rows: T[];
  columns: DataCol<T>[];
  rowKey: (row: T) => string;
  ranges?: RangeDef<T>[];
  selectable?: boolean;
  /** امکان خاموش کردن صفحه‌بندی از خود جدول؛ پیش‌فرض روشن */
  defaultPaging?: boolean;
  pageSizeOptions?: number[];
  onRowClick?: (row: T) => void;
  /** ستون عملیات (ویرایش/حذف و…) — بدون سرچ/سورت */
  renderActions?: (row: T) => React.ReactNode;
  emptyText?: string;
  toolbar?: React.ReactNode;
  /** کلید ذخیره پیش‌فرض صفحه‌بندی این لیست در localStorage */
  storageKey?: string;
};

const PAGING_KEY = 'tarazman-paging';
const PAGE_KEY = 'tarazman-page-size';

function norm(v: string | number): string {
  return toEnDigits(String(v ?? '')).toLowerCase().trim();
}

/** مقایسه تاریخ شمسی «YYYY/MM/DD» (ارقام فارسی هم پذیرفته می‌شود) */
function cmpDate(a: string | number, b: string | number): number {
  const pa = toEnDigits(String(a)).split('/').map(x => parseInt(x, 10) || 0);
  const pb = toEnDigits(String(b)).split('/').map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function rawVal<T>(col: DataCol<T>, row: T): string | number {
  if (col.val) return col.val(row);
  return ((row as Record<string, unknown>)[col.key] ?? '') as string | number;
}

function numVal(v: string | number): number {
  if (typeof v === 'number') return v;
  const n = parseFloat(toEnDigits(String(v)).replace(/[,،\s]/g, ''));
  return isNaN(n) ? 0 : n;
}

export default function DataList<T>({
  rows, columns, rowKey, ranges = [], selectable = true,
  defaultPaging = true, pageSizeOptions = [10, 20, 50, 100, 1000],
  onRowClick, renderActions, emptyText, toolbar, storageKey,
}: Props<T>) {
  /* ---- وضعیت فیلترها ---- */
  const [rangeDraft, setRangeDraft] = useState<Record<string, { from: string; to: string }>>({});
  const [rangeOn, setRangeOn] = useState<Record<string, { from: string; to: string }>>({});
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [colQ, setColQ] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());

  /* ---- صفحه‌بندی (با ذخیره پیش‌فرض کاربر) ---- */
  const [paging, setPaging] = useState(defaultPaging);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const pageStorageKey = storageKey ? `${PAGE_KEY}:${storageKey}` : PAGE_KEY;
  useEffect(() => {
    try {
      const p = localStorage.getItem(PAGING_KEY);
      if (p) setPaging(p === '1');
      const s = parseInt(localStorage.getItem(pageStorageKey) || localStorage.getItem(PAGE_KEY) || '', 10);
      if (s > 0) setPageSize(s);
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const applyPaging = (v: boolean) => { setPaging(v); try { localStorage.setItem(PAGING_KEY, v ? '1' : '0'); } catch { } };
  const applyPageSize = (n: number) => {
    setPageSize(n);
    try { localStorage.setItem(pageStorageKey, String(n)); localStorage.setItem(PAGE_KEY, String(n)); } catch { }
  };

  /* ---- ۱. فیلتر بازه شماره/تاریخ ---- */
  const ranged = useMemo(() => rows.filter(r => ranges.every(rd => {
    const c = rangeOn[rd.key];
    if (!c) return true;
    const v = rd.get(r);
    if (rd.kind === 'num') {
      const n = numVal(v);
      if (c.from !== '' && n < numVal(c.from)) return false;
      if (c.to !== '' && n > numVal(c.to)) return false;
      return true;
    }
    if (c.from !== '' && cmpDate(v, c.from) < 0) return false;
    if (c.to !== '' && cmpDate(v, c.to) > 0) return false;
    return true;
  })), [rows, ranges, rangeOn]);

  /* ---- ۲. جستجوی سراسری (دکمه) ---- */
  const searched = useMemo(() => {
    const nq = norm(q);
    if (!nq) return ranged;
    return ranged.filter(r => columns.some(c => norm(rawVal(c, r)).includes(nq)));
  }, [ranged, q, columns]);

  /* ---- ۵. سرچ هر ستون (زنده) ---- */
  const filtered = useMemo(() => {
    const active = Object.entries(colQ).filter(([, v]) => norm(v) !== '');
    if (!active.length) return searched;
    return searched.filter(r => active.every(([k, v]) => {
      const col = columns.find(c => c.key === k);
      if (!col) return true;
      return norm(rawVal(col, r)).includes(norm(v));
    }));
  }, [searched, colQ, columns]);

  /* ---- ۴. سورت هر ستون ---- */
  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find(c => c.key === sort.key);
    if (!col) return filtered;
    const arr = [...filtered];
    arr.sort((a, b) => {
      const va = rawVal(col, a), vb = rawVal(col, b);
      let cmp: number;
      if (col.kind === 'num' || col.kind === 'money') cmp = numVal(va) - numVal(vb);
      else if (col.kind === 'date') cmp = cmpDate(va, vb);
      else cmp = String(va).localeCompare(String(vb), 'fa');
      return sort.dir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [filtered, sort, columns]);

  /* ---- صفحه‌بندی نهایی ---- */
  const totalRows = sorted.length;
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = paging ? sorted.slice((safePage - 1) * pageSize, safePage * pageSize) : sorted;

  useEffect(() => { setPage(1); }, [q, colQ, rangeOn, sort, pageSize, paging]);

  /* ---- ۶. انتخاب ردیف‌ها ---- */
  const allSelected = totalRows > 0 && sorted.every(r => sel.has(rowKey(r)));
  const toggleRow = (k: string) => {
    const n = new Set(sel);
    if (n.has(k)) n.delete(k); else n.add(k);
    setSel(n);
  };
  const toggleAll = () => {
    if (allSelected) setSel(new Set());
    else setSel(new Set(sorted.map(r => rowKey(r))));
  };

  /* ---- ۷. ردیف جمع ---- */
  const totalCols = columns.filter(c => c.total);
  const selectedInView = sorted.filter(r => sel.has(rowKey(r)));
  const useSelected = selectable && selectedInView.length > 0;
  const sumSource = useSelected ? selectedInView : sorted;
  const sumOf = (col: DataCol<T>) => sumSource.reduce((acc, r) => acc + numVal(rawVal(col, r)), 0);

  const headerSpan = columns.length + (selectable ? 1 : 0) + (renderActions ? 1 : 0);

  const setSortFor = (key: string) => {
    setSort(s => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* نوار ابزار: بازه + جستجو + صفحه‌بندی */}
      <div className="dl-toolbar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
        {ranges.map(rd => {
          const d = rangeDraft[rd.key] || { from: '', to: '' };
          return (
            <div key={rd.key} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span className="muted" style={{ fontSize: 10.5 }}>{rd.label}</span>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <input className="input mono" style={{ width: 92, direction: 'ltr' }} placeholder={rd.kind === 'date' ? '۱۴۰۵/۰۱/۰۱' : 'از'}
                  value={d.from}
                  onChange={e => setRangeDraft({ ...rangeDraft, [rd.key]: { ...d, from: e.target.value } })} />
                <span className="muted">—</span>
                <input className="input mono" style={{ width: 92, direction: 'ltr' }} placeholder={rd.kind === 'date' ? '۱۴۰۵/۱۲/۲۹' : 'تا'}
                  value={d.to}
                  onChange={e => setRangeDraft({ ...rangeDraft, [rd.key]: { ...d, to: e.target.value } })} />
                <MetalButton size="sm" icon="check" title="اعمال بازه"
                  onClick={() => setRangeOn({ ...rangeOn, [rd.key]: d })} />
                <MetalButton size="icon" icon="x" variant="dark" title="پاک کردن بازه"
                  onClick={() => { setRangeDraft({ ...rangeDraft, [rd.key]: { from: '', to: '' } }); const n = { ...rangeOn }; delete n[rd.key]; setRangeOn(n); }} />
              </div>
            </div>
          );
        })}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1, minWidth: 180 }}>
          <span className="muted" style={{ fontSize: 10.5 }}>جستجو در همه فیلدها</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <input className="input" style={{ flex: 1 }} placeholder="بخشی از نام/شرح/شماره/مبلغ… (Enter)"
              value={qInput}
              onChange={e => setQInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') setQ(qInput); }} />
            <MetalButton size="sm" icon="search" onClick={() => setQ(qInput)}>جستجو</MetalButton>
            {(q !== '') && <MetalButton size="sm" variant="dark" icon="x" onClick={() => { setQ(''); setQInput(''); }} title="پاک کردن جستجو" />}
          </div>
        </div>

        {toolbar}

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, cursor: 'pointer' }}>
            <input type="checkbox" checked={paging} onChange={e => applyPaging(e.target.checked)} />
            صفحه‌بندی
          </label>
          {paging && (
            <select className="select" style={{ width: 'auto' }} value={pageSize} onChange={e => applyPageSize(parseInt(e.target.value, 10))} title="تعداد ردیف هر صفحه (به‌عنوان پیش‌فرض ذخیره می‌شود)">
              {pageSizeOptions.map(n => <option key={n} value={n}>{toFaDigits(n)} ردیف</option>)}
            </select>
          )}
        </div>
      </div>

      {/* جدول */}
      <div style={{ overflowX: 'auto' }}>
        <table className="table dl-table">
          <thead>
            <tr>
              {selectable && (
                <th style={{ width: 34 }}>
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} title="انتخاب همه نتایج فیلترشده" />
                </th>
              )}
              {columns.map(c => (
                <th key={c.key} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap', width: c.width }}
                  onClick={() => setSortFor(c.key)}
                  title="کلیک: مرتب‌سازی صعودی/نزولی">
                  <FitText>
                    {c.label}
                    {sort?.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                  </FitText>
                </th>
              ))}
              {renderActions && <th style={{ width: 100 }}>عملیات</th>}
            </tr>
            <tr>
              {selectable && <th />}
              {columns.map(c => (
                <th key={c.key} style={{ fontWeight: 400 }}>
                  <input className="input" style={{ width: '100%', padding: '3px 6px', fontSize: 11 }}
                    placeholder="جستجو…"
                    value={colQ[c.key] || ''}
                    onChange={e => setColQ({ ...colQ, [c.key]: e.target.value })} />
                </th>
              ))}
              {renderActions && <th />}
            </tr>
          </thead>
          <tbody>
            {pageRows.map(r => {
              const k = rowKey(r);
              return (
                <tr key={k} onClick={onRowClick ? () => onRowClick(r) : undefined}
                  style={onRowClick ? { cursor: 'pointer' } : undefined}>
                  {selectable && (
                    <td onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={sel.has(k)} onChange={() => toggleRow(k)} />
                    </td>
                  )}
                  {columns.map(c => (
                    <td key={c.key} className="fit-cell" style={{ maxWidth: 260 }}>
                      <FitText>
                        {c.render ? c.render(r) : fmtCell(c, rawVal(c, r))}
                      </FitText>
                    </td>
                  ))}
                  {renderActions && <td onClick={e => e.stopPropagation()}>{renderActions(r)}</td>}
                </tr>
              );
            })}
            {totalRows === 0 && (
              <tr><td colSpan={headerSpan} className="muted" style={{ textAlign: 'center', padding: 14 }}>
                {emptyText || 'داده‌ای برای نمایش وجود ندارد'}
              </td></tr>
            )}
          </tbody>
          <tfoot>
            {totalRows > 0 && (
              <tr>
                {selectable && <td />}
                {columns.map((c, i) => (
                  <td key={c.key} style={{ fontWeight: 700 }}>
                    {i === 0 && (
                      <FitText>
                        {useSelected
                          ? `جمع ردیف‌های انتخاب‌شده (${toFaDigits(selectedInView.length)} ردیف)`
                          : `جمع بازه نمایش‌داده‌شده (${toFaDigits(totalRows)} ردیف)`}
                      </FitText>
                    )}
                    {c.total ? <FitText>{faNum(sumOf(c))}</FitText> : null}
                  </td>
                ))}
                {renderActions && <td />}
              </tr>
            )}
          </tfoot>
        </table>
      </div>

      {/* نوار صفحه‌بندی */}
      {paging && totalRows > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 11 }}>
            نمایش {toFaDigits(totalRows === 0 ? 0 : (safePage - 1) * pageSize + 1)}–{toFaDigits(Math.min(safePage * pageSize, totalRows))} از {toFaDigits(totalRows)}
          </span>
          <div className="spacer" style={{ flex: 1 }} />
          <MetalButton size="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>قبلی</MetalButton>
          <span className="badge dim">{toFaDigits(safePage)} / {toFaDigits(pageCount)}</span>
          <MetalButton size="sm" disabled={safePage >= pageCount} onClick={() => setPage(p => Math.min(pageCount, p + 1))}>بعدی</MetalButton>
        </div>
      )}
    </div>
  );
}

function fmtCell<T>(c: DataCol<T>, v: string | number): React.ReactNode {
  if (v === '' || v === null || v === undefined) return '';
  if (c.kind === 'money' || c.kind === 'num') return typeof v === 'number' ? faNum(v) : faNum(numVal(v));
  if (c.kind === 'date') return toFaDigits(String(v));
  return String(v);
}
