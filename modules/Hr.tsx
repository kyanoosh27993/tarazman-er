'use client';

/* لایه HR — موج ۵ (DEC-33 — رفع T-R35-001/002/005)
 *   تب ۱: پرونده پرسنلی — استخدام/قرارداد/شعبه بیمه برای هر کارمند
 *   تب ۲: تسویه خروج — محاسبه سنوات/عیدی/مرخصی ذخیره (ماده ۲۴ و ۶۶ ق.کار + مصوبه عیدی ۱۴۰۵)
 *   تب ۳: لیست بیمه — خروجی CSV استاندارد سامانه Tamin.ir از لیست‌های حقوق ثبت‌شده */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Employee, PayrollRun, endOfServiceSettlement, insuranceListCsv } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import { downloadText } from '@/components/ui';

type Tab = 'files' | 'settle' | 'ins';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'files', label: 'پرونده پرسنلی', icon: 'users' },
  { id: 'settle', label: 'تسویه خروج', icon: 'exchange' },
  { id: 'ins', label: 'لیست بیمه (CSV)', icon: 'doc' },
];

export default function Hr() {
  const { data, setData, showToast, audit } = useStore();
  const [tab, setTab] = useState<Tab>('files');

  /* --- پرونده پرسنلی --- */
  const [editId, setEditId] = useState<string>('');
  const [ef, setEf] = useState({ hireDate: '', insuranceNo: '', contractNo: '', contractEnd: '' });
  const openFile = (e: Employee) => {
    setEditId(e.id);
    setEf({ hireDate: e.hireDate || '', insuranceNo: e.insuranceNo || '', contractNo: e.contractNo || '', contractEnd: e.contractEnd || '' });
  };
  const saveFile = () => {
    const emp = data.employees.find(x => x.id === editId);
    if (!emp) { showToast('کارمند را از جدول انتخاب کنید', 'bad'); return; }
    setData({ employees: data.employees.map(x => x.id === editId ? { ...x, ...ef } : x) });
    audit('edit', 'پرونده پرسنلی', editId, `بروزرسانی پرونده ${emp.title} — استخدام ${ef.hireDate || '—'} قرارداد ${ef.contractNo || '—'}`);
    showToast('پرونده پرسنلی ذخیره شد');
  };

  const fileCols = [
    { key: 'code', label: 'کد', width: 80 },
    { key: 'title', label: 'نام و نام خانوادگی' },
    { key: 'nationalId', label: 'کد ملی', width: 130 },
    { key: 'hireDate', label: 'استخدام', kind: 'date', width: 110, val: (e: Employee) => e.hireDate || '', render: (e: Employee) => e.hireDate || <span className="muted">—</span> },
    { key: 'contractNo', label: 'قرارداد', width: 110, val: (e: Employee) => e.contractNo || '', render: (e: Employee) => e.contractNo || <span className="muted">—</span> },
    { key: 'contractEnd', label: 'پایان قرارداد', kind: 'date', width: 120, val: (e: Employee) => e.contractEnd || '', render: (e: Employee) => (e.contractEnd ? <Badge kind="info">{e.contractEnd}</Badge> : <span className="muted">—</span>) },
    { key: 'active', label: 'وضعیت', width: 100, val: (e: Employee) => (e.active ? 'فعال' : 'غیرفعال'), render: (e: Employee) => (e.active ? <Badge kind="ok">فعال</Badge> : <Badge kind="dim">غیرفعال</Badge>) },
  ] as DataCol<Employee>[];

  /* --- تسویه خروج --- */
  const [st, setSt] = useState({ empId: '', monthlyWage: 0, daysOfService: 365, unusedLeaveDays: 0 });
  const stEmp = data.employees.find(e => e.id === st.empId);
  const stRes = useMemo(() => endOfServiceSettlement({ monthlyWage: st.monthlyWage || (stEmp?.baseSalary || 0), daysOfService: st.daysOfService, unusedLeaveDays: st.unusedLeaveDays }), [st, stEmp]);
  const doTerminate = () => {
    if (!stEmp) { showToast('کارمند را انتخاب کنید', 'bad'); return; }
    if (!window.confirm(`تسویه ${stEmp.title} ثبت شود؟ (کارمند غیرفعال می‌شود)`)) return;
    setData({ employees: data.employees.map(x => x.id === stEmp.id ? { ...x, active: false, terminatedAt: todayStr() } : x) });
    audit('status', 'تسویه خروج', stEmp.id, `${stEmp.title} — سنوات ${stRes.seniat} + عیدی ${stRes.eydi} + مرخصی ${stRes.leavePay} = ${stRes.total} ریال`);
    showToast(`تسویه ثبت شد — جمع ${faNum(stRes.total)} ریال؛ سناد تسویه با «سند دستی» (۵۲۰۱/۵۲۰۳ ↔ ۲۱۰۵/۱۱۰۲)`);
  };

  /* --- لیست بیمه --- */
  const runs = data.payrolls;
  const downloadIns = (run: PayrollRun) => {
    const { headers, rows } = insuranceListCsv(run, data.employees);
    downloadText(`لیست-بیمه-${run.yearMonth}.csv`, [headers.join(','), ...rows.map(r => r.join(','))].join('\n'), 'text/csv;charset=utf-8');
    showToast(`CSV لیست بیمه ${run.yearMonth} دانلود شد (${faNum(rows.length)} ردیف — ستون‌های استاندارد)`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        {TABS.map(x => <button key={x.id} className={`tab${tab === x.id ? ' active' : ''}`} onClick={() => setTab(x.id)}>{x.label}</button>)}
      </div>

      {tab === 'files' && (
        <Panel icon="users" title="پرونده پرسنلی (DEC-33 — رفع T-R35-001)">
          <DataList rows={data.employees} columns={fileCols} rowKey={e => e.id}
            ranges={[{ key: 'hireDate', label: 'بازه تاریخ استخدام', kind: 'date', get: e => e.hireDate || '' }]}
            emptyText="کارمندی ثبت نشده است — از ماژول حقوق و دستمزد اضافه کنید"
            storageKey="hr-files"
            renderActions={e => <MetalButton size="sm" icon="edit" onClick={() => openFile(e)}>پرونده</MetalButton>} />
          {editId && (
            <div className="form-row" style={{ marginTop: 10 }}>
              <Field label="تاریخ استخدام"><DateInput value={ef.hireDate} onChange={v => setEf({ ...ef, hireDate: v })} /></Field>
              <Field label="شماره بیمه تأمین اجتماعی"><TextInput value={ef.insuranceNo} onChange={e2 => setEf({ ...ef, insuranceNo: e2.target.value })} /></Field>
              <Field label="شماره قرارداد"><TextInput value={ef.contractNo} onChange={e2 => setEf({ ...ef, contractNo: e2.target.value })} /></Field>
              <Field label="پایان قرارداد"><DateInput value={ef.contractEnd} onChange={v => setEf({ ...ef, contractEnd: v })} /></Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <MetalButton icon="save" variant="gold" onClick={saveFile}>ذخیره پرونده</MetalButton>
              </div>
            </div>
          )}
          <div className="hint-box">چرخه استخدام: ثبت کارمند در حقوق و دستمزد ← تکمیل پرونده (استخدام/بیمه/قرارداد) در همین تب ← کارکرد ماهانه از حضور (موج ۱) ← تسویه خروج در تب دوم.</div>
        </Panel>
      )}

      {tab === 'settle' && (
        <Panel icon="exchange" title="تسویه خروج (DEC-33 — رفع T-R35-002)">
          <div className="form-row">
            <Field label="کارمند">
              <select className="select" value={st.empId} onChange={e2 => {
                const emp = data.employees.find(x => x.id === e2.target.value);
                setSt({ ...st, empId: e2.target.value, monthlyWage: emp?.baseSalary || 0 });
              }}>
                <option value="">— انتخاب کارمند —</option>
                {data.employees.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
              </select>
            </Field>
            <Field label="آخرین حقوق ماهانه (ریال)"><NumberInput value={st.monthlyWage} onChange={v => setSt({ ...st, monthlyWage: v })} /></Field>
            <Field label="روزهای خدمت (کل)"><NumberInput value={st.daysOfService} onChange={v => setSt({ ...st, daysOfService: v })} /></Field>
            <Field label="مرخصی ذخیره (روز)"><NumberInput value={st.unusedLeaveDays} onChange={v => setSt({ ...st, unusedLeaveDays: v })} /></Field>
          </div>
          <table className="table" style={{ maxWidth: 520, marginTop: 8 }}>
            <tbody>
              <tr><td>سنوات خدمت — ماده ۲۴ ق.کار (یک ماه آخرین حقوق به‌ازای هر سال خدمت)</td><td className="num">{faNum(stRes.seniat)}</td></tr>
              <tr><td>عیدی پایان خدمت — مصوبه ۱۴۰۵ (۲× پایه روزانه سنوات × روزهای کارکرد)</td><td className="num">{faNum(stRes.eydi)}</td></tr>
              <tr><td>مرخصی ذخیره — ماده ۶۶ ق.کار</td><td className="num">{faNum(stRes.leavePay)}</td></tr>
              <tr><td><b>جمع تسویه</b></td><td className="num diff-ok"><b>{faNum(stRes.total)} ریال</b></td></tr>
            </tbody>
          </table>
          <div className="toolbar" style={{ marginTop: 8 }}>
            <MetalButton icon="check" variant="gold" onClick={doTerminate}>ثبت تسویه و خروج کارمند</MetalButton>
          </div>
        </Panel>
      )}

      {tab === 'ins' && (
        <Panel icon="doc" title="لیست بیمه — CSV استاندارد سامانه Tamin.ir (رفع T-R35-005)">
          {!runs.length && <div className="muted">لیست حقوقی ثبت نشده است</div>}
          {runs.map(r => (
            <div key={r.id} className="toolbar" style={{ marginTop: 6 }}>
              <b>لیست {r.yearMonth}</b>
              <span className="muted">{faNum(r.lines.length)} کارمند — مشمول {faNum(r.lines.reduce((t, l) => t + l.insBase, 0))} ریال</span>
              <div className="spacer" />
              <MetalButton icon="download" onClick={() => downloadIns(r)}>دانلود CSV</MetalButton>
            </div>
          ))}
          <div className="hint-box">ستون‌ها: نام و نام خانوادگی، کد ملی، شماره بیمه، از/تا تاریخ، مزد مشمول بیمه، سهم کارگر (۷٪)، سهم کارفرما + بیکاری (۲۳٪). مبنای مشمول بیمه با سقف ماده ۳۶ ق.ت.أ محاسبه شده است (سقف ۷× حداقل مزد).</div>
        </Panel>
      )}
    </div>
  );
}
