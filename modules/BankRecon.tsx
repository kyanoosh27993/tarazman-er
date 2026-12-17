'use client';

/* مغایرت‌گیری بانکی — موج ۶ (DEC-23 — رفع بحرانی T-R37-1)
 * تطبیق تراکنش‌های دفتری یک حساب بانک با صورت‌حساب بانک (ورودی دستی/چسباندن CSV):
 * جفت‌های تطبیق‌شده + «در دفاتر، در بانک نیست» + «در بانک، در دفاتر نیست» + تفاوت مانده
 * (این نقطه دقیقاً همان بخش «پیشنهادی کامل» گزارش کارشناس ۳۷ در دفتر یافته‌هاست) */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { bankReconcile, ReconStatementLine, ReconRow, findAccByCode } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { toEnDigits, todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Badge, Field, DateInput, Select, TextInput } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

const STATUS_LABEL: Record<ReconRow['status'], string> = {
  matched: 'تطبیق شد', 'ledger-only': 'در دفاتر — در بانک نیست', 'stmt-only': 'در بانک — در دفاتر نیست',
};
const STATUS_KIND: Record<ReconRow['status'], 'ok' | 'warn' | 'bad'> = {
  matched: 'ok', 'ledger-only': 'warn', 'stmt-only': 'bad',
};

/** تبدیل متن صورت‌حساب (هر سطر: تاریخ,شرح,مبلغ) به آرایه */
function parseStatement(text: string): ReconStatementLine[] {
  const out: ReconStatementLine[] = [];
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let k = 0;
  for (const line of lines) {
    if (/^تاریخ|^date/i.test(line)) continue; // هدر
    const parts = line.split(/[,;\t]/).map(p => p.trim());
    if (parts.length < 3) continue;
    const amount = parseFloat(toEnDigits(parts[2]).replace(/[,\s]/g, ''));
    if (!Number.isFinite(amount)) continue;
    out.push({ id: 'st-' + (++k), date: toEnDigits(parts[0]), desc: parts[1] || 'تراکنش بانک', amount });
  }
  return out;
}

export default function BankRecon() {
  const { data, showToast, audit } = useStore();
  const accounts = data.accounts.filter(a => a.isLeaf && (a.code || '').startsWith('1102'));
  const [bankAccId, setBankAccId] = useState(accounts[0]?.id || findAccByCode(data.accounts, '1102'));
  const [uptoDate, setUptoDate] = useState(todayStr());
  const [stmtText, setStmtText] = useState('');
  const [ran, setRan] = useState(false);

  const statement = useMemo(() => parseStatement(stmtText), [stmtText]);
  const res = useMemo(
    () => (ran ? bankReconcile(data.sanads, data.accounts, bankAccId, statement, uptoDate) : null),
    [ran, data.sanads, data.accounts, bankAccId, statement, uptoDate],
  );

  const cols = [
    { key: 'date', label: 'تاریخ', kind: 'date', width: 110 },
    { key: 'desc', label: 'شرح دفتری / بانکی' },
    { key: 'ledgerAmount', label: 'مبلغ دفتری (ریال)', kind: 'money', total: true, width: 170, val: (r: ReconRow) => r.ledgerAmount, render: (r: ReconRow) => (r.ledgerAmount ? faNum(r.ledgerAmount) : '—') },
    { key: 'status', label: 'وضعیت', width: 180, val: (r: ReconRow) => STATUS_LABEL[r.status], render: (r: ReconRow) => <Badge kind={STATUS_KIND[r.status]}>{STATUS_LABEL[r.status]}</Badge> },
    { key: 'stmtDesc', label: 'شرح صورت‌حساب بانک', val: (r: ReconRow) => r.stmtDesc || '', render: (r: ReconRow) => r.stmtDesc || '—' },
  ] as DataCol<ReconRow>[];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="bank" title="مغایرت‌گیری بانکی (DEC-23 — رفع بحرانی T-R37-1)">
        <div className="hint-box">
          تراکنش‌های دفتری حساب بانک (اسناد قطعی/قفل) با صورت‌حساب بانک تطبیق داده می‌شود.
          صورت‌حساب را به‌صورت سه‌ستونه بچسبانید (هر سطر): <b className="mono">تاریخ,شرح,مبلغ</b> — مثال:
          <br /><span className="mono">1405/09/01,واریز مشتری,10000000</span><br />
          جفت‌سازی بر مبنای مبلغ دقیق + امتیاز تطابق شرح و تاریخ؛ مانده نهایی هر سمت و تفاوت گزارش می‌شود.
        </div>
        <div className="form-row" style={{ marginTop: 10 }}>
          <Field label="حساب بانک">
            <Select value={bankAccId} onChange={v => { setBankAccId(v); setRan(false); }}
              options={(accounts.length ? accounts : [{ id: '', code: '1102', title: 'بانک — یافت نشد' }]).map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
          </Field>
          <Field label="تا تاریخ"><DateInput value={uptoDate} onChange={v => { setUptoDate(v); setRan(false); }} ariaLabel="تا تاریخ مغایرت‌گیری" /></Field>
        </div>
        <Field label="صورت‌حساب بانک (چسباندن متن — تاریخ,شرح,مبلغ)">
          <TextInput
            style={{ minHeight: 110, fontFamily: 'monospace', paddingTop: 6 }}
            value={stmtText}
            onChange={e => { setStmtText(e.target.value); setRan(false); }}
            placeholder={'1405/09/01,واریز مشتری الف,10000000\n1405/09/05,کارمزد بانک,250000'}
          />
        </Field>
        <div className="toolbar" style={{ marginTop: 8 }}>
          <MetalButton icon="search" variant="gold" disabled={!bankAccId || !statement.length}
            onClick={() => {
              setRan(true);
              audit('status', 'مغایرت‌گیری بانکی', bankAccId, `اجرای مغایرت‌گیری تا ${uptoDate} — ${statement.length} سطر صورت‌حساب`);
            }}>اجرای مغایرت‌گیری</MetalButton>
          {!!statement.length && <span className="muted">{faNum(statement.length)} سطر صورت‌حساب شناسایی شد</span>}
        </div>
      </Panel>

      {res && (
        <Panel icon="journal" title="نتیجه مغایرت‌گیری">
          <div className="grid-3" style={{ marginBottom: 8 }}>
            <div className="stat-card glass"><span className="stat-label">مانده دفتری</span><span className="stat-value">{faNum(res.bookBalance)}</span></div>
            <div className="stat-card glass"><span className="stat-label">مانده صورت‌حساب بانک</span><span className="stat-value">{faNum(res.statementBalance)}</span></div>
            <div className="stat-card glass"><span className="stat-label">تفاوت مغایرت</span><span className="stat-value">{faNum(res.diff)}</span></div>
          </div>
          <div className="toolbar" style={{ marginBottom: 6 }}>
            <Badge kind="ok">تطبیق‌شده: {faNum(res.matched)}</Badge>
            <Badge kind="warn">فقط در دفاتر: {faNum(res.ledgerOnly)}</Badge>
            <Badge kind="bad">فقط در بانک: {faNum(res.stmtOnly)}</Badge>
            <Badge kind={Math.abs(res.diff) < 1 ? 'ok' : 'warn'}>
              {Math.abs(res.diff) < 1 ? 'تراز کامل ✓' : 'مغایرت دارای تفاوت — بررسی کنید'}
            </Badge>
          </div>
          <DataList rows={res.rows} columns={cols} rowKey={r => (r.ledgerId || '—') + (r.stmtId || '')}
            ranges={[{ key: 'date', label: 'بازه تاریخ', kind: 'date', get: r => r.date }]}
            emptyText="موردی نیست" storageKey="bankrecon" />
          <div className="hint-box">
            «فقط در دفاتر» = ثبت‌شده در برنامه اما در صورت‌حساب این بازه نیست (چک در جریان/تسویه نشده).
            «فقط در بانک» = در بانک ثبت شده اما در برنامه سند ندارد — سند آن را ثبت کنید.
          </div>
        </Panel>
      )}
    </div>
  );
}
