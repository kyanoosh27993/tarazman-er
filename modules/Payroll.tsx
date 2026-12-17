'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto } from '@/lib/store';
import {
  Employee, PayrollLineInput, PayrollRun, calcPayrollLine, payrollTotals, sanadRowsPayroll,
  RATES_1405, SALARY_EXEMPT_MONTHLY, basketOfMonth, attendanceWorkdays, type AttDay, uid,
} from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr, todayJ, MONTHS } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal, downloadText } from '@/components/ui';

const SHIFT_LABEL: Record<Employee['shiftType'], string> = {
  none: 'بدون نوبت‌کاری',
  me: 'صبح و عصر (+۱۰٪)',
  mn: 'صبح و شب (+۲۲.۵٪)',
  three: 'سه‌نوبت (+۱۵٪)',
};

const emptyEmp: Employee = {
  id: '', code: '', title: '', nationalId: '', personnelNo: '',
  baseSalary: RATES_1405.minMonthWage, kids: 0, married: false, shiftType: 'none', accountNo: '', active: true,
};

export default function Payroll() {
  const { data, setData, showToast, openModule, audit } = useStore();
  const am = accMap(data.accounts);
  const t = todayJ();

  /* ---------- کارکنان ---------- */
  const [empOpen, setEmpOpen] = useState(false);
  const [empForm, setEmpForm] = useState<Employee>(emptyEmp);

  const saveEmp = () => {
    if (!empForm.title.trim()) { showToast('نام کارمند الزامی است', 'bad'); return; }
    if (!/^\d{10}$/.test(empForm.nationalId)) { showToast('کد ملی باید ۱۰ رقم باشد', 'bad'); return; }
    if (empForm.id) {
      setData({ employees: data.employees.map(e => (e.id === empForm.id ? empForm : e)) });
      showToast('کارمند ویرایش شد');
    } else {
      const code = 'E-' + String(data.employees.length + 1).padStart(2, '0');
      setData({ employees: [...data.employees, { ...empForm, id: uid(), code }] });
      showToast(`کارمند ${empForm.title} با کد ${code} ثبت شد`);
    }
    setEmpOpen(false);
  };

  const delEmp = (e: Employee) => {
    if (!window.confirm(`کارمند «${e.title}» حذف شود؟`)) return;
    setData({ employees: data.employees.filter(x => x.id !== e.id) });
    showToast('حذف شد');
  };

  /* ---------- لیست حقوق ماه ---------- */
  const ymDefault = `${t.jy}-${String(t.jm).padStart(2, '0')}`;
  const [ym, setYm] = useState(ymDefault);
  const [inputs, setInputs] = useState<Record<string, PayrollLineInput>>({});
  const [runOpen, setRunOpen] = useState(false);
  const [slip, setSlip] = useState<PayrollRun['lines'][number] | null>(null);
  const [viewRun, setViewRun] = useState<PayrollRun | null>(null);
  /* موج ۱ — حضور حداقلی (DEC-33 جزء؛ رفع T-R35-003): ثبت خلاصه ماهانه حضور و اشتقاق روز کارکرد */
  const [attForm, setAttForm] = useState<AttDay | null>(null);

  const attOfMonth = (empId: string): AttDay | undefined =>
    data.attendance.find(a => a.empId === empId && a.yearMonth === ym);

  const applyAttendance = () => {
    if (!attForm) return;
    const days = attendanceWorkdays(attForm) || 0;
    setInp(attForm.empId, { days });
    setData({
      attendance: [...data.attendance.filter(a => !(a.empId === attForm.empId && a.yearMonth === attForm.yearMonth)), attForm],
    });
    showToast(`حضور ${monthLabel} ثبت شد — روز کارکرد مزدبگیر: ${faNum(days)} روز`);
    setAttForm(null);
  };

  const monthLabel = useMemo(() => {
    const [y, m] = ym.split('-').map(Number);
    return `${MONTHS[(m || 1) - 1]} ${y}`;
  }, [ym]);

  const getInp = (e: Employee): PayrollLineInput =>
    inputs[e.id] || { empId: e.id, days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 };

  const setInp = (empId: string, patch: Partial<PayrollLineInput>) => {
    setInputs(prev => {
      const cur = prev[empId] || { empId, days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 };
      return { ...prev, [empId]: { ...cur, ...patch } };
    });
  };

  const activeEmps = data.employees.filter(e => e.active);
  /* موج ۱ — رقم بن کارگری بر اساس مصوبه افزایش از ۱ دی ۱۴۰۵ به تفکیک ماه انتخابی اعمال می‌شود */
  const computed = useMemo(() => activeEmps.map(e => calcPayrollLine(e, getInp(e), RATES_1405, ym)), [activeEmps, inputs, ym]);

  const totals = useMemo(() => {
    const fake: PayrollRun = { id: '', yearMonth: ym, date: '', desc: '', lines: computed };
    return payrollTotals(fake);
  }, [computed, ym]);

  const saveRun = () => {
    if (!computed.length) { showToast('کارمندی فعال وجود ندارد', 'bad'); return; }
    const run: PayrollRun = { id: uid(), yearMonth: ym, date: todayStr(), desc: `لیست حقوق ${monthLabel}`, lines: computed };
    /* موج ۱ — رفع بحرانی T-R34-01 (DEC-03): حساب ۲۱۰۷ سایر کسورات پرداختنی اضافه شد تا سند حقوق
       با «کسورات دیگر» (مساعده/وام) متوازن بماند؛ assert تراز در addSanadAuto هم گارد دارد */
    const drafts = sanadRowsPayroll(run, {
      salary: am.salaryExp, insEmp: am.insEmpExp, insPay: am.insPayable, taxSal: am.salaryTaxPay, bank: am.bank,
      otherDedPay: am.otherDedPay,
    });
    if (drafts.some(d => !d.accountId)) { showToast('حساب‌های پیش‌فرض حقوق در کدینگ یافت نشد (۵۲۰۱/۵۲۰۲/۲۱۰۵/۲۱۰۶/۲۱۰۷/۱۱۰۲)', 'bad'); return; }
    const auto = addSanadAuto(data, drafts, run.date, `لیست حقوق ${monthLabel}`, `حقوق ${ym}`);
    audit('create', 'لیست حقوق', run.id, `لیست حقوق ${ym} — سند ${auto.sanad.no} — ${faNum(computed.reduce((t, l) => t + l.gross, 0))} ریال ناخالص`);
    setData({
      payrolls: [...data.payrolls, { ...run, sanadId: auto.sanad.id }],
      sanads: auto.sanads,
      counters: { ...data.counters, sanad: auto.counters.sanad },
    });
    showToast(`لیست حقوق ${monthLabel} ثبت شد — سند ${auto.sanad.no} صادر شد`);
    setInputs({});
    setRunOpen(false);
  };

  const delRun = (r: PayrollRun) => {
    if (!window.confirm(`لیست حقوق ${r.yearMonth} و سند آن حذف شود؟`)) return;
    setData({ payrolls: data.payrolls.filter(x => x.id !== r.id), sanads: data.sanads.filter(s => s.id !== r.sanadId) });
    showToast('حذف شد');
  };

  /* ---------- خروجی‌ها ---------- */
  const insList = (r: PayrollRun) => {
    const head = 'ردیف\tکد ملی\tنام و نام خانوادگی\tحقوق مشمول بیمه\tبیمه سهم کارگر (۷٪)\tبیمه سهم کارفرما (۲۳٪)\tجمع حق بیمه';
    const rows = r.lines.map((l, i) => {
      const empEmp = Math.round(l.insBase * 0.23);
      return [i + 1, l.nationalId, l.title, l.insBase, l.insWorker, empEmp, l.insWorker + empEmp].join('\t');
    });
    downloadText(`لیست-بیمه-${r.yearMonth}.csv`, [head, ...rows].join('\n'), 'text/csv;charset=utf-8');
    showToast('لیست بیمه دانلود شد');
  };

  const wpwhFiles = (r: PayrollRun) => {
    /* فایل wp/wh سامانه جامع مالیات‌های مستقیم (my.tax.gov.ir)
       wp = مشخصات و پرداخت‌های مشمول / wh = کسورات قانونی — جدول‌بندی semicolon با سطر عنوان
       مبنای محاسبه: ماده ۸۴ (پله‌های مالیات حقوق ۱۴۰۵) و قانون تامین اجتماعی */
    const ym = r.yearMonth.replace('-', '/');
    const wpHead = ['کد ملی', 'نام و نام خانوادگی', 'شماره پرسنلی', 'حقوق پایه', 'اضافه‌کاری', 'شب‌کاری', 'نوبت‌کاری', 'مزایای مستمر مشمول', 'پایه سنوات', 'حق مسکن', 'بن کارگری', 'مزایای غیرمستمر', 'جمع درآمد مشمول بیمه', 'جمع مزایا', 'سهم بیمه بیمه‌شده (۷٪)', 'مالیات حقوق (ماده ۸۴)', 'خالص پرداختی', 'سال/ماه'];
    const wpRows = r.lines.map(l => [
      l.nationalId, l.title, l.empId.slice(0, 6), l.base, l.overtime, l.nightAdd, l.shiftAdd,
      l.fixedAllow, l.seniors, l.housing, l.basket, l.bonus, l.insBase, l.gross,
      l.insWorker, l.tax, l.net, ym,
    ].join(';'));
    const wp = wpHead.join(';') + '\n' + wpRows.join('\n');
    const whHead = ['کد ملی', 'مالیات حقوق پرداختنی', 'بیمه سهم بیمه‌شده', 'سایر کسورات (مساعده/وام)', 'جمع کسورات', 'سال/ماه'];
    const whRows = r.lines.map(l => [
      l.nationalId, l.tax, l.insWorker, l.otherDed, l.tax + l.insWorker + l.otherDed, ym,
    ].join(';'));
    const wh = whHead.join(';') + '\n' + whRows.join('\n');
    downloadText(`wp-${r.yearMonth}.txt`, wp);
    downloadText(`wh-${r.yearMonth}.txt`, wh);
    showToast('فایل‌های wp/wh سامانه مالیات حقوق دانلود شد (جدول‌بندی semicolon — قابل باز شدن در Excel)');
  };

  const payrolls = data.payrolls.slice().sort((a, b) => b.yearMonth.localeCompare(a.yearMonth));
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="toolbar">
        <MetalButton icon="users" onClick={() => { setEmpForm(emptyEmp); setEmpOpen(true); }}>افزودن کارمند</MetalButton>
        <MetalButton icon="docplus" variant="gold" onClick={() => setRunOpen(o => !o)}>محاسبه لیست حقوق</MetalButton>
        <span className="muted">حداقل مزد ماهانه ۱۴۰۵: {faNum(RATES_1405.minMonthWage)} ریال — معافیت مالیات حقوق: {faNum(SALARY_EXEMPT_MONTHLY)} ریال (ماده ۸۴ + بودجه ۱۴۰۵)</span>
      </div>

      {runOpen && (
        <Panel icon="building" title={`محاسبه حقوق ${monthLabel} — قوانین ۱۴۰۵`}>
          <div className="form-row">
            <Field label="سال و ماه حقوق">
              <Select value={ym} onChange={setYm} options={Array.from({ length: 12 }, (_, i) => {
                const m = i + 1;
                const mm = String(m).padStart(2, '0');
                const yy = m >= t.jm ? t.jy - 1 : t.jy;
                return { value: `${yy}-${mm}`, label: `${MONTHS[i]} ${yy}` };
              })} />
            </Field>
            <Field label="تاریخ ثبت"><DateInput value={todayStr()} onChange={() => {}} /></Field>
          </div>

          <table className="table" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th>کارمند</th>
                <th style={{ width: 80 }}>کارکرد (روز)</th>
                <th style={{ width: 110 }}>اضافه‌کاری (ساعت)</th>
                <th style={{ width: 100 }}>شب‌کاری (ساعت)</th>
                <th style={{ width: 140 }}>مزایای مستمر</th>
                <th style={{ width: 130 }}>پاداش غیرمستمر</th>
                <th style={{ width: 130 }}>کسورات دیگر</th>
                <th style={{ width: 110, textAlign: 'left' }}>کل مزایا</th>
                <th style={{ width: 100, textAlign: 'left' }}>بیمه ۷٪</th>
                <th style={{ width: 100, textAlign: 'left' }}>مالیات</th>
                <th style={{ width: 110, textAlign: 'left' }}>خالص</th>
                <th style={{ width: 44 }} />
              </tr>
            </thead>
            <tbody>
              {computed.map(l => {
                const e = activeEmps.find(x => x.id === l.empId)!;
                return (
                  <tr key={l.empId} className="row-hover">
                    <td>
                      <b>{e.title}</b>
                      <div className="muted" style={{ fontSize: 10.5 }}>{SHIFT_LABEL[e.shiftType]}{e.married ? ` — تاهل${e.kids ? ` + ${faNumOpt(e.kids)} فرزند` : ''}` : ''}</div>
                    </td>
                    <td>
                      <NumberInput value={l.days} onChange={v => setInp(l.empId, { days: v })} />
                      <MetalButton size="sm" icon="plus" title="ثبت کارکرد از حضور (DEC-33 جزء)"
                        onClick={() => {
                          const a = attOfMonth(l.empId);
                          setAttForm(a || { id: uid(), empId: l.empId, yearMonth: ym, present: 30, leavePaid: 0, leaveSick: 0, leaveUnpaid: 0, mission: 0, absent: 0 });
                        }}>از حضور</MetalButton>
                    </td>
                    <td><NumberInput value={l.overtimeHours} onChange={v => setInp(l.empId, { overtimeHours: v })} /></td>
                    <td><NumberInput value={l.nightHours} onChange={v => setInp(l.empId, { nightHours: v })} /></td>
                    <td><NumberInput value={l.fixedAllow} onChange={v => setInp(l.empId, { fixedAllow: v })} /></td>
                    <td><NumberInput value={l.bonus} onChange={v => setInp(l.empId, { bonus: v })} /></td>
                    <td><NumberInput value={l.otherDed} onChange={v => setInp(l.empId, { otherDed: v })} /></td>
                    <td className="num">{faNum(l.gross)}</td>
                    <td className="num">{faNum(l.insWorker)}</td>
                    <td className="num">{faNum(l.tax)}</td>
                    <td className="num diff-ok">{faNum(l.net)}</td>
                    <td><MetalButton size="icon" icon="doc" title="فیش حقوقی" onClick={() => setSlip(l)} /></td>
                  </tr>
                );
              })}
              {!computed.length && <tr><td colSpan={12} className="muted">کارمندی فعال نیست — ابتدا کارمند اضافه کنید</td></tr>}
            </tbody>
          </table>

          <div className="grid-2" style={{ marginTop: 12 }}>
            <div className="hint-box">
              مبنای محاسبه ۱۴۰۵: اضافه‌کاری = مزد ÷ ۲۲۰ ساعت × ۱.۴؛ شب‌کاری ۳۵٪ مضاف (۲۲ تا ۶)؛ نوبت‌کاری طبق تبصره ۱.
              <br />عائله‌مندی (تاهل/اولاد) و حق مسکن/بن از مبنای مالیات معاف است (ماده ۹۲ ق.م.م — رفع T-R28-2)؛
              سقف حقوق مشمول بیمه = ۷ × حداقل مزد ماهانه (ماده ۳۶).
              <br />بن کارگری ماه انتخابی: {faNum(basketOfMonth(ym))} ریال — از ۱ دی ۱۴۰۵ رقم مصوب جدید (مصوبه ۱۸ آذر ۱۴۰۵).
              <br />سند خودکار: بدهکار هزینه حقوق + بیمه کارفرما / بستانکار بیمه پرداختنی + مالیات حقوق + بانک (خالص) + سایر کسورات پرداختنی (۲۱۰۷).
            </div>
            <table className="table glass" style={{ borderRadius: 12 }}>
              <tbody>
                <tr><td>جمع مزایا</td><td className="num">{faNum(totals.gross)}</td></tr>
                <tr><td>بیمه سهم کارگر (۷٪)</td><td className="num">{faNum(totals.insWorker)}</td></tr>
                <tr><td>بیمه سهم کارفرما (۲۳٪)</td><td className="num">{faNum(totals.insEmp)}</td></tr>
                <tr><td>مالیات حقوق (پله‌های ۱۴۰۵)</td><td className="num">{faNum(totals.tax)}</td></tr>
                <tr><td><b>خالص پرداختی</b></td><td className="num diff-ok">{faNum(totals.net)}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" size="lg" onClick={saveRun}>ثبت لیست حقوق و صدور سند</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setRunOpen(false)}>انصراف</MetalButton>
          </div>
        </Panel>
      )}

      <Panel icon="users" title="کارکنان">
        <table className="table">
          <thead>
            <tr><th>کد</th><th>نام</th><th>کد ملی</th><th>شماره پرسنلی</th><th style={{ width: 130, textAlign: 'left' }}>مزد پایه</th><th>نوبت‌کاری</th><th>تاهل/فرزند</th><th>وضعیت</th><th style={{ width: 90 }} /></tr>
          </thead>
          <tbody>
            {data.employees.map(e => (
              <tr key={e.id} className="row-hover">
                <td className="mono">{e.code}</td>
                <td><b>{e.title}</b></td>
                <td className="mono">{faNumOpt(e.nationalId)}</td>
                <td className="mono">{faNumOpt(e.personnelNo)}</td>
                <td className="num">{faNum(e.baseSalary)}</td>
                <td>{SHIFT_LABEL[e.shiftType]}</td>
                <td>{e.married ? 'متأهل' : 'مجرد'}{e.kids ? ` — ${faNumOpt(e.kids)} فرزند` : ''}</td>
                <td><Badge kind={e.active ? 'ok' : 'dim'}>{e.active ? 'فعال' : 'غیرفعال'}</Badge></td>
                <td>
                  <MetalButton size="icon" icon="edit" title="ویرایش" onClick={() => { setEmpForm(e); setEmpOpen(true); }} />
                  <MetalButton size="icon" icon="trash" variant="danger" title="حذف" onClick={() => delEmp(e)} />
                </td>
              </tr>
            ))}
            {!data.employees.length && <tr><td colSpan={9} className="muted">کارمندی ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>

      <Panel icon="journal" title="لیست‌های حقوق ثبت‌شده">
        <table className="table">
          <thead>
            <tr><th>ماه</th><th>تاریخ ثبت</th><th style={{ width: 120, textAlign: 'left' }}>جمع مزایا</th><th style={{ width: 110, textAlign: 'left' }}>بیمه کل</th><th style={{ width: 110, textAlign: 'left' }}>مالیات</th><th style={{ width: 120, textAlign: 'left' }}>خالص</th><th>سند</th><th style={{ width: 190 }} /></tr>
          </thead>
          <tbody>
            {payrolls.map(r => {
              const pt = payrollTotals(r);
              return (
                <tr key={r.id} className="row-hover">
                  <td className="mono">{r.yearMonth}</td>
                  <td className="mono">{r.date}</td>
                  <td className="num">{faNum(pt.gross)}</td>
                  <td className="num">{faNum(pt.insTotal)}</td>
                  <td className="num">{faNum(pt.tax)}</td>
                  <td className="num diff-ok">{faNum(pt.net)}</td>
                  <td>
                    {r.sanadId && sanadById.get(r.sanadId) ? (
                      <MetalButton size="sm" onClick={() => openModule('sanad', 'سند دستی', { viewSanadId: r.sanadId })}>سند {sanadById.get(r.sanadId)!.no}</MetalButton>
                    ) : '—'}
                  </td>
                  <td>
                    <MetalButton size="sm" icon="doc" title="مشاهده ردیف‌ها" onClick={() => setViewRun(r)}>ردیف‌ها</MetalButton>
                    <MetalButton size="sm" icon="download" title="لیست بیمه CSV" onClick={() => insList(r)}>لیست بیمه</MetalButton>
                    <MetalButton size="sm" icon="save" title="فایل wp/wh مالیات حقوق" onClick={() => wpwhFiles(r)}>wp/wh</MetalButton>
                    <MetalButton size="icon" icon="trash" variant="danger" title="حذف" onClick={() => delRun(r)} />
                  </td>
                </tr>
              );
            })}
            {!payrolls.length && <tr><td colSpan={8} className="muted">لیستی ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>

      {/* ---------- مودال حضور حداقلی (موج ۱ — DEC-33 جزء) ---------- */}
      {attForm && (
        <Modal title={`حضور ${monthLabel} — ${activeEmps.find(e => e.id === attForm.empId)?.title || ''}`} onClose={() => setAttForm(null)}>
          <div className="form-row">
            <Field label="روزهای حاضر"><NumberInput value={attForm.present} onChange={v => setAttForm({ ...attForm, present: v })} /></Field>
            <Field label="مرخصی استحقاقی"><NumberInput value={attForm.leavePaid} onChange={v => setAttForm({ ...attForm, leavePaid: v })} /></Field>
            <Field label="مرخصی استعلاجی"><NumberInput value={attForm.leaveSick} onChange={v => setAttForm({ ...attForm, leaveSick: v })} /></Field>
            <Field label="مأموریت"><NumberInput value={attForm.mission} onChange={v => setAttForm({ ...attForm, mission: v })} /></Field>
            <Field label="مرخصی بدون حقوق"><NumberInput value={attForm.leaveUnpaid} onChange={v => setAttForm({ ...attForm, leaveUnpaid: v })} /></Field>
            <Field label="غیبت"><NumberInput value={attForm.absent} onChange={v => setAttForm({ ...attForm, absent: v })} /></Field>
          </div>
          <div className="hint-box">
            روز کارکرد مزدبگیر = حاضر + استحقاقی + استعلاجی + مأموریت (مرخصی بدون حقوق و غیبت شمارش نمی‌شود) —
            رفع T-R35-003: روز کارکرد لیست حقوق از همین رکورد اشتقاق می‌یابد؛ حق مسکن/بن با کاهش کارکرد به‌تناسب اعمال می‌شود.
          </div>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" onClick={applyAttendance}>اعمال روی لیست حقوق</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setAttForm(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {/* ---------- مودال کارمند ---------- */}
      {empOpen && (
        <Modal title={empForm.id ? `ویرایش کارمند ${empForm.title}` : 'افزودن کارمند'} onClose={() => setEmpOpen(false)}>
          <div className="form-row">
            <Field label="نام و نام خانوادگی"><TextInput value={empForm.title} onChange={e => setEmpForm({ ...empForm, title: e.target.value })} /></Field>
            <Field label="کد ملی (۱۰ رقم)"><TextInput className="mono" value={empForm.nationalId} onChange={e => setEmpForm({ ...empForm, nationalId: e.target.value.replace(/\D/g, '') })} placeholder="مثال: 0079123456" /></Field>
            <Field label="شماره پرسنلی"><TextInput value={empForm.personnelNo} onChange={e => setEmpForm({ ...empForm, personnelNo: e.target.value })} /></Field>
            <Field label="مزد پایه ماهانه (ریال)"><NumberInput value={empForm.baseSalary} onChange={v => setEmpForm({ ...empForm, baseSalary: v })} /></Field>
            <Field label="نوع نوبت‌کاری"><Select value={empForm.shiftType} onChange={v => setEmpForm({ ...empForm, shiftType: v as Employee['shiftType'] })} options={Object.entries(SHIFT_LABEL).map(([value, label]) => ({ value, label }))} /></Field>
            <Field label="تعداد فرزند (سقف ۲)"><NumberInput value={empForm.kids} onChange={v => setEmpForm({ ...empForm, kids: v })} /></Field>
            <Field label="وضعیت تاهل"><Select value={empForm.married ? 'y' : 'n'} onChange={v => setEmpForm({ ...empForm, married: v === 'y' })} options={[{ value: 'n', label: 'مجرد' }, { value: 'y', label: 'متأهل' }]} /></Field>
            <Field label="شماره شبا / حساب"><TextInput value={empForm.accountNo} onChange={e => setEmpForm({ ...empForm, accountNo: e.target.value })} /></Field>
            <Field label="وضعیت"><Select value={empForm.active ? 'y' : 'n'} onChange={v => setEmpForm({ ...empForm, active: v === 'y' })} options={[{ value: 'y', label: 'فعال' }, { value: 'n', label: 'غیرفعال' }]} /></Field>
          </div>
          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={saveEmp}>ذخیره کارمند</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setEmpOpen(false)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {/* ---------- فیش حقوقی ---------- */}
      {slip && (
        <Modal title={`فیش حقوقی — ${slip.title} — ${monthLabel}`} onClose={() => setSlip(null)} wide>
          <div className="grid-2">
            <table className="table glass" style={{ borderRadius: 12 }}>
              <tbody>
                <tr><td colSpan={2}><b>مزایا</b></td></tr>
                <tr><td>مزد پایه ({faNumOpt(slip.days)} روز)</td><td className="num">{faNum(slip.base)}</td></tr>
                <tr><td>اضافه‌کاری (×۱.۴)</td><td className="num">{faNum(slip.overtime)}</td></tr>
                <tr><td>شب‌کاری (۳۵٪ مضاف)</td><td className="num">{faNum(slip.nightAdd)}</td></tr>
                <tr><td>نوبت‌کاری</td><td className="num">{faNum(slip.shiftAdd)}</td></tr>
                <tr><td>پایه سنوات</td><td className="num">{faNum(slip.seniors)}</td></tr>
                <tr><td>حق مسکن</td><td className="num">{faNum(slip.housing)}</td></tr>
                <tr><td>بن کارگری</td><td className="num">{faNum(slip.basket)}</td></tr>
                <tr><td>مزایای مستمر</td><td className="num">{faNum(slip.fixedAllow)}</td></tr>
                <tr><td>پاداش</td><td className="num">{faNum(slip.bonus)}</td></tr>
                <tr><td>حق تاهل</td><td className="num">{faNum(slip.marriage)}</td></tr>
                <tr><td>حق اولاد</td><td className="num">{faNum(slip.child)}</td></tr>
                <tr><td><b>جمع مزایا</b></td><td className="num diff-ok"><b>{faNum(slip.gross)}</b></td></tr>
              </tbody>
            </table>
            <table className="table glass" style={{ borderRadius: 12 }}>
              <tbody>
                <tr><td colSpan={2}><b>کسورات</b></td></tr>
                <tr><td>حقوق مشمول بیمه (سقف ۷×حداقل){slip.capped && <Badge kind="warn">سقف ماده ۳۶ اعمال شد</Badge>}</td><td className="num">{faNum(slip.insBase)}</td></tr>
                <tr><td>بیمه سهم کارگر (۷٪)</td><td className="num">{faNum(slip.insWorker)}</td></tr>
                <tr><td>درآمد مشمول مالیات (پس از معافیت مسکن/بن — ماده ۹۲)</td><td className="num">{faNum(slip.taxBase)}</td></tr>
                <tr><td>مالیات حقوق (پله‌های ۱۴۰۵)</td><td className="num">{faNum(slip.tax)}</td></tr>
                <tr><td>کسورات دیگر (مساعده/وام)</td><td className="num">{faNum(slip.otherDed)}</td></tr>
                <tr><td colSpan={2} style={{ height: 14 }} /></tr>
                <tr><td><b>خالص پرداختی</b></td><td className="num diff-ok"><b>{faNum(slip.net)}</b></td></tr>
                <tr><td colSpan={2} className="muted" style={{ fontSize: 10.5 }}>پرداخت به حساب: {activeEmps.find(e => e.id === slip.empId)?.accountNo || '—'}</td></tr>
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {/* ---------- مشاهده ردیف‌های لیست حقوق ---------- */}
      {viewRun && (
        <Modal title={`ردیف‌های لیست حقوق ${viewRun.yearMonth}`} onClose={() => setViewRun(null)} wide>
          <table className="table">
            <thead>
              <tr><th>کارمند</th><th>کد ملی</th><th style={{ width: 100, textAlign: 'left' }}>کل مزایا</th><th style={{ width: 100, textAlign: 'left' }}>بیمه ۷٪</th><th style={{ width: 100, textAlign: 'left' }}>مالیات</th><th style={{ width: 100, textAlign: 'left' }}>کسور دیگر</th><th style={{ width: 110, textAlign: 'left' }}>خالص</th><th style={{ width: 50 }} /></tr>
            </thead>
            <tbody>
              {viewRun.lines.map((l, i) => (
                <tr key={i}>
                  <td><b>{l.title}</b></td>
                  <td className="mono">{faNumOpt(l.nationalId)}</td>
                  <td className="num">{faNum(l.gross)}</td>
                  <td className="num">{faNum(l.insWorker)}</td>
                  <td className="num">{faNum(l.tax)}</td>
                  <td className="num">{faNum(l.otherDed)}</td>
                  <td className="num diff-ok">{faNum(l.net)}</td>
                  <td><MetalButton size="icon" icon="doc" title="فیش" onClick={() => { setSlip(l); setViewRun(null); }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  );
}
