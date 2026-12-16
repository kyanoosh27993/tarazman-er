'use client';

/* مرور حساب‌ها — بندهای ۱۴ و ۱۵ اصلاحات ۲۳گانه (مأخذ: docs/CORRECTIONS-PLAN-01.md §۱-۱ الگوی یونیک)
 * زنجیره مرور پنجره‌درپنجره: گروه ← کل ← معین ← تفصیلی ← تفصیلی دوگانه (بعد ۱ / بعد ۲) ← گزارش تفضیلی (ردیف‌های سند)
 * در هر سطح: بازه تاریخ و بازه شماره سند + فقط اسناد قطعی (فیلتر هر بخش — الگوی یونیک) + لیست‌ها همه طبق «قانون لیست‌ها» (DataList — بند ۱۰)
 * drill-down کامل: از هر سطح تا ردیف سند، و از ردیف سند باز شدن پنجره سند (openMode کاربر)
 * بند ۱۵: جستجو در همه اطلاعات ثبت‌شده تفضیلی‌ها (کد، عنوان، گروه، حساب، شرح ردیف سند) — DataList سرچ همه ستون‌ها را می‌دهد */

import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { cmpSanadBook, Account, Sanad, SanadRow } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { cmpDate } from '@/lib/jalali';
import { Panel, MetalButton, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import Icon from '@/components/Icon';

type Turn = { bed: number; bes: number };
type AccRow = { id: string; code: string; title: string; bed: number; bes: number; balBed: number; balBes: number; hasChild: boolean; isLeaf: boolean };
type BookRow = { key: string; sanadId: string; date: string; no: number; aatf: number; accCode: string; accTitle: string; desc: string; bed: number; bes: number; float1: string; float2: string; status: string };
type FloatRow = { key: string; dim: 1 | 2; fid: string; fcode: string; ftitle: string; fgroup: string; bed: number; bes: number };

const LEVEL_TITLES = ['', 'گروه', 'کل', 'معین', 'تفصیلی'];

/* فیلتر بازه سراسری — الگوی یونیک: فیلتر کردن هر بخش در همه سطوح مرور */
function passFilters(s: Sanad, f: { fromDate: string; toDate: string; fromNo: string; toNo: string; onlyFinal: boolean }): boolean {
  if (f.onlyFinal && s.status === 'draft') return false;
  if (f.fromDate && cmpDate(s.date, f.fromDate) < 0) return false;
  if (f.toDate && cmpDate(s.date, f.toDate) > 0) return false;
  const fromNo = parseInt(f.fromNo, 10), toNo = parseInt(f.toNo, 10);
  if (Number.isFinite(fromNo) && s.no < fromNo) return false;
  if (Number.isFinite(toNo) && s.no > toNo) return false;
  return true;
}

export default function AccountReview({ params }: { params?: any }) {
  const { data, openModule } = useStore();

  const [filters, setFilters] = useState({ fromDate: '', toDate: '', fromNo: '', toNo: '', onlyFinal: false });
  const [path, setPath] = useState<string[]>([]);
  /* اگر با accId از گزارش دیگری آمده (کلیک‌پذیری تراز آزمایشی و کارت‌های داشبورد — بند ۳)، مسیر از ریشه تا آن حساب باز شود */
  const initAccId: string | undefined = params?.accId;
  useEffect(() => {
    if (!initAccId || !data.accounts.length) return; /* تا hydrate داده صبر کن */
    const byId = new Map(data.accounts.map(a => [a.id, a]));
    const chain: string[] = [];
    let cur = byId.get(initAccId);
    while (cur) { chain.unshift(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined; }
    setPath(chain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initAccId, data.accounts.length]);
  /* پنل گزارش تفضیلی: حساب جاری + (اختیاری) تفصیلی دوگانه انتخاب‌شده */
  const [detail, setDetail] = useState<{ accId: string; dim?: 1 | 2; fid?: string } | null>(null);

  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);
  const floatById = useMemo(() => new Map(data.floats.map(f => [f.id, f])), [data.floats]);
  const fgroupById = useMemo(() => new Map(data.floatGroups.map(g => [g.id, g])), [data.floatGroups]);

  const filteredSanads = useMemo(() => data.sanads.filter(s => passFilters(s, filters)), [data.sanads, filters]);

  /* گردش خام هر حساب (بدون roll-up) — فقط ردیف‌های داخل بازه */
  const rawTurn = useMemo(() => {
    const m = new Map<string, Turn>();
    for (const s of filteredSanads) {
      for (const r of s.rows) {
        const t = m.get(r.accountId) || { bed: 0, bes: 0 };
        t.bed += r.bed; t.bes += r.bes;
        m.set(r.accountId, t);
      }
    }
    return m;
  }, [filteredSanads]);

  /* جمع بازگشتی گردش زیرمجموعه یک حساب (شامل خودش) */
  const subtreeTurn = useMemo(() => {
    const children = new Map<string, string[]>();
    for (const a of data.accounts) {
      if (!a.parentId) continue;
      const arr = children.get(a.parentId) || [];
      arr.push(a.id);
      children.set(a.parentId, arr);
    }
    const memo = new Map<string, Turn>();
    const calc = (id: string): Turn => {
      if (memo.has(id)) return memo.get(id)!;
      const self = rawTurn.get(id) || { bed: 0, bes: 0 };
      const t: Turn = { bed: self.bed, bes: self.bes };
      for (const c of children.get(id) || []) {
        const ct = calc(c);
        t.bed += ct.bed; t.bes += ct.bes;
      }
      memo.set(id, t);
      return t;
    };
    return { children, calc };
  }, [data.accounts, rawTurn]);

  const isDescendant = (accId: string, rootId: string): boolean => {
    let cur = accById.get(accId);
    while (cur) { if (cur.id === rootId) return true; cur = cur.parentId ? accById.get(cur.parentId) : undefined; }
    return false;
  };

  const rowsFor = (parentId: string | null): AccRow[] => {
    const list = data.accounts.filter(a => a.parentId === parentId)
      .sort((a, b) => a.code.localeCompare(b.code, 'fa'));
    return list.map(a => {
      const t = subtreeTurn.calc(a.id);
      const bal = t.bed - t.bes;
      return { id: a.id, code: a.code, title: a.title, bed: t.bed, bes: t.bes, balBed: bal > 0 ? bal : 0, balBes: bal < 0 ? -bal : 0, hasChild: (subtreeTurn.children.get(a.id) || []).length > 0, isLeaf: a.isLeaf };
    });
  };

  const accCols = (depth: number): DataCol<AccRow>[] => [
    { key: 'code', label: 'کد', kind: 'text', width: 110 },
    { key: 'title', label: `عنوان (${LEVEL_TITLES[depth] || 'حساب'})` },
    { key: 'bed', label: 'گردش بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار', kind: 'money', total: true },
    { key: 'balBed', label: 'مانده بدهکار', kind: 'money', total: true },
    { key: 'balBes', label: 'مانده بستانکار', kind: 'money', total: true },
  ];

  /* ردیف‌های کتاب (گزارش تفضیلی) یک حساب — با ابعاد شناور */
  const bookRows = (accId: string, dim?: 1 | 2, fid?: string): BookRow[] => {
    const out: BookRow[] = [];
    for (const s of [...filteredSanads].sort(cmpSanadBook)) {
      for (const r of s.rows) {
        if (!isDescendant(r.accountId, accId)) continue;
        if (dim === 1 && r.float1Id !== fid) continue;
        if (dim === 2 && r.float2Id !== fid) continue;
        const a = accById.get(r.accountId);
        out.push({
          key: r.id, sanadId: s.id, date: s.date, no: s.no, aatf: s.aatf,
          accCode: a?.code || '؟', accTitle: a?.title || '؟', desc: r.desc || s.desc,
          bed: r.bed, bes: r.bes,
          float1: r.float1Id ? (floatById.get(r.float1Id)?.title || '؟') : '—',
          float2: r.float2Id ? (floatById.get(r.float2Id)?.title || '؟') : '—',
          status: s.status,
        });
      }
    }
    return out;
  };

  /* توزیع گردش یک حساب بر ابعاد شناور (سطوح تفصیلی دوگانه — بعد ۱ و بعد ۲) */
  const floatRowsFor = (accId: string, dim: 1 | 2): FloatRow[] => {
    const agg = new Map<string, Turn>();
    for (const s of filteredSanads) {
      for (const r of s.rows) {
        if (!isDescendant(r.accountId, accId)) continue;
        const fid = dim === 1 ? r.float1Id : r.float2Id;
        if (!fid) continue;
        const t = agg.get(fid) || { bed: 0, bes: 0 };
        t.bed += r.bed; t.bes += r.bes;
        agg.set(fid, t);
      }
    }
    return [...agg.entries()].map(([fid, t]) => {
      const f = floatById.get(fid);
      const bal = t.bed - t.bes;
      return { key: dim + ':' + fid, dim, fid, fcode: f?.code || '؟', ftitle: f?.title || '؟', fgroup: f ? (fgroupById.get(f.groupId)?.title || '—') : '—', bed: t.bed, bes: t.bes, balBed: bal > 0 ? bal : 0, balBes: bal < 0 ? -bal : 0 };
    }).sort((a, b) => a.fcode.localeCompare(b.fcode, 'fa'));
  };

  const openSanad = (sanadId: string, no: number) => openModule('sanad', `سند شماره ${no}`, { viewSanadId: sanadId });

  /* پنل‌های زنجیره کنار هم — هر کدام پنجره مستقل داخل پنجره مرور (پنجره در پنجره) */
  const SidePanel = ({ w, children }: { w: number; children: React.ReactNode }) => (
    <div style={{ minWidth: w, flex: `1 0 ${w}px` }}>{children}</div>
  );

  const bookCols: DataCol<BookRow>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'no', label: 'سند', kind: 'num', width: 58 },
    { key: 'aatf', label: 'عطف', kind: 'num', width: 58 },
    { key: 'accCode', label: 'کد حساب', kind: 'text', width: 92 },
    { key: 'accTitle', label: 'حساب', width: 150 },
    { key: 'desc', label: 'شرح' },
    { key: 'bed', label: 'بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'بستانکار', kind: 'money', total: true },
    { key: 'float1', label: 'بعد شناور ۱', width: 130 },
    { key: 'float2', label: 'بعد شناور ۲', width: 130 },
  ];

  const floatCols: DataCol<FloatRow>[] = [
    { key: 'fcode', label: 'کد', kind: 'text', width: 70 },
    { key: 'ftitle', label: 'عنوان تفصیلی دوگانه' },
    { key: 'fgroup', label: 'گروه', width: 150 },
    { key: 'bed', label: 'گردش بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار', kind: 'money', total: true },
    { key: 'balBed', label: 'مانده بدهکار', kind: 'money', total: true },
    { key: 'balBes', label: 'مانده بستانکار', kind: 'money', total: true },
  ];

  /* پنل یک سطح از زنجیره مرور */
  const LevelPanel = ({ depth, parentId }: { depth: number; parentId: string | null }) => {
    const rows = rowsFor(parentId);
    const parent = parentId ? accById.get(parentId) : null;
    return (
      <SidePanel w={480}>
        <Panel
          icon="tree"
          title={`${LEVEL_TITLES[depth] || 'حساب'}${parent ? ` — درون ${parent.code} ${parent.title}` : ' — ریشه درخت حساب‌ها'}`}
        >
          <DataList
            rows={rows}
            columns={accCols(depth)}
            rowKey={r => r.id}
            selectable={false}
            storageKey={`accreview-l${depth}`}
            emptyText="حسابی در این سطح نیست"
            onRowClick={r => {
              if (r.hasChild) setPath(p => [...p.slice(0, depth - 1), r.id]);
              else setDetail({ accId: r.id });
            }}
            renderActions={r => (
              <>
                {r.hasChild && <MetalButton size="icon" icon="chevL" title="باز کردن سطح بعد" onClick={e => { e.stopPropagation(); setPath(p => [...p.slice(0, depth - 1), r.id]); }} />}
                <MetalButton size="icon" icon="journal" title="گزارش تفضیلی این حساب (ردیف‌های سند)" onClick={e => { e.stopPropagation(); setDetail({ accId: r.id }); }} />
              </>
            )}
          />
        </Panel>
      </SidePanel>
    );
  };

  const detailRows = detail ? bookRows(detail.accId, detail.dim, detail.fid) : [];
  const detailAcc = detail ? accById.get(detail.accId) : null;
  const detailFloat = detail?.fid ? floatById.get(detail.fid) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* تنظیمات بازه — الگوی یونیک: فیلتر کردن هر بخش */}
      <Panel icon="gear" title="بازه مرور (اعمال روی همه سطوح و همه پنل‌های این پنجره)">
        <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input className="input" style={{ width: 110 }} placeholder="از تاریخ — ۱۴۰۵/۰۱/۰۱" value={filters.fromDate}
            onChange={e => setFilters(f => ({ ...f, fromDate: e.target.value }))} />
          <input className="input" style={{ width: 110 }} placeholder="تا تاریخ — ۱۴۰۵/۱۲/۲۹" value={filters.toDate}
            onChange={e => setFilters(f => ({ ...f, toDate: e.target.value }))} />
          <input className="input" style={{ width: 90 }} placeholder="از سند #" value={filters.fromNo}
            onChange={e => setFilters(f => ({ ...f, fromNo: e.target.value.replace(/[^\d]/g, '') }))} />
          <input className="input" style={{ width: 90 }} placeholder="تا سند #" value={filters.toNo}
            onChange={e => setFilters(f => ({ ...f, toNo: e.target.value.replace(/[^\d]/g, '') }))} />
          <MetalButton size="sm" variant={filters.onlyFinal ? 'green' : 'silver'} onClick={() => setFilters(f => ({ ...f, onlyFinal: !f.onlyFinal }))}>
            {filters.onlyFinal ? 'فقط اسناد قطعی ✓' : 'همه اسناد'}
          </MetalButton>
          {(path.length > 0 || detail) && (
            <MetalButton size="sm" icon="undo" onClick={() => { setPath([]); setDetail(null); }}>بازگشت به ریشه</MetalButton>
          )}
          <span className="muted">اسناد داخل بازه: {faNum(filteredSanads.length)}</span>
        </div>
        <div className="hint-box">
          زنجیره مرور (الگوی یونیک — بند ۱۴): <b>گروه ← کل ← معین ← تفصیلی ← تفصیلی دوگانه ← گزارش تفضیلی</b> — کلیک هر حساب سطح بعد را کنار پنل‌های قبلی باز می‌کند (پنجره در پنجره) و از هر ردیف می‌توانید پنجره خود سند را باز کنید. جستجوی هر پنل روی همه ستون‌ها (کد، عنوان، گروه، شرح ردیف، ابعاد شناور) کار می‌کند (بند ۱۵).
        </div>
      </Panel>

      {/* زنجیره پنل‌ها — پنجره در پنجره */}
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', alignItems: 'flex-start' }}>
        <LevelPanel depth={1} parentId={null} />
        {path.map((pid, i) => (
          <LevelPanel key={pid} depth={i + 2} parentId={pid} />
        ))}

        {/* سطح تفصیلی دوگانه — توزیع گردش حساب جاری بر دو بعد شناور */}
        {path.length > 0 && !detail && (() => {
          const cur = accById.get(path[path.length - 1])!;
          const rows1 = floatRowsFor(cur.id, 1);
          const rows2 = floatRowsFor(cur.id, 2);
          if (!rows1.length && !rows2.length) return (
            <SidePanel w={420}>
              <Panel icon="layers" title="تفصیلی دوگانه">
                <div className="hint-box">برای حساب {cur.code} — {cur.title} هنوز بعد شناورِی روی ردیف اسناد ثبت نشده است. در سند دستی (تنظیمات «حسابداری ۸ سطحی») دو بعد شناور هر ردیف را پر کنید.</div>
              </Panel>
            </SidePanel>
          );
          return (
            <>
              {[{ dim: 1 as const, rows: rows1 }, { dim: 2 as const, rows: rows2 }].map(({ dim, rows }) => (
                rows.length > 0 && (
                  <SidePanel key={dim} w={420}>
                    <Panel icon="layers" title={`تفصیلی دوگانه — بعد شناور ${dim}`}>
                      <DataList
                        rows={rows}
                        columns={floatCols}
                        rowKey={r => r.key}
                        selectable={false}
                        storageKey={`accreview-f${dim}`}
                        onRowClick={r => setDetail({ accId: cur.id, dim, fid: r.fid })}
                        renderActions={r => (
                          <MetalButton size="icon" icon="journal" title="گزارش تفضیلی این بعد" onClick={e => { e.stopPropagation(); setDetail({ accId: cur.id, dim, fid: r.fid }); }} />
                        )}
                      />
                    </Panel>
                  </SidePanel>
                )
              ))}
            </>
          );
        })()}

        {/* پنل گزارش تفضیلی — ردیف‌های سند؛ drill-down کامل تا سند */}
        {detail && detailAcc && (
          <SidePanel w={560}>
            <Panel icon="journal" title={`گزارش تفضیلی — ${detailAcc.code} ${detailAcc.title}${detailFloat ? ` / بعد ${detail.dim}: ${detailFloat.title}` : ''}`}>
              <div className="toolbar">
                <MetalButton size="sm" icon="undo" onClick={() => setDetail(null)}>بازگشت به سطوح</MetalButton>
                <span className="muted">{faNum(detailRows.length)} ردیف</span>
              </div>
              <DataList
                rows={detailRows}
                columns={bookCols}
                rowKey={r => r.key}
                selectable={false}
                storageKey="accreview-book"
                emptyText="ردیفی داخل این بازه نیست"
                onRowClick={r => openSanad(r.sanadId, r.no)}
                renderActions={r => (
                  <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${r.no}`} onClick={e => { e.stopPropagation(); openSanad(r.sanadId, r.no); }} />
                )}
              />
              <div className="hint-box">
                کلیک هر ردیف = باز شدن پنجره خود سند حسابداری (drill-down کامل — مأخذ یونیک). جستجوی این پنل در همه اطلاعات ثبت‌شده ردیف‌ها می‌گردد: کد و عنوان تفصیلی دوگانه، حساب، شرح، تاریخ، شماره سند و عطف (بند ۱۵).
              </div>
            </Panel>
          </SidePanel>
        )}
      </div>
    </div>
  );
}
