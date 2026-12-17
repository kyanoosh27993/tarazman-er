'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Account, uid } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, Select, Modal, Badge } from '@/components/ui';
import Icon from '@/components/Icon';

const GROUP_LABEL: Record<string, string> = {
  asset: 'دارایی', liability: 'بدهی', equity: 'سرمایه', income: 'درآمد', expense: 'هزینه', memo: 'انتظامی',
};
const LEVEL_LABEL = ['', 'گروه', 'کل', 'معین', 'تفصیلی', 'تفصیلی دوگانه'];

export default function ChartOfAccounts() {
  const { data, setData, showToast, settings } = useStore();
  const maxLevel = settings.eightLevel ? 5 : 4;
  const [q, setQ] = useState('');
  const [openNodes, setOpenNodes] = useState<Set<string>>(new Set(['g1', 'g2', 'g3', 'g4', 'g5']));
  const [editAcc, setEditAcc] = useState<Account | null>(null);
  const [editParent, setEditParent] = useState<string | null>(null);
  const [form, setForm] = useState({ code: '', title: '', kind: 'both', group: 'asset' });

  const usedInSanad = (id: string) => data.sanads.some(s => s.rows.some(r => r.accountId === id));

  const startNew = (parentId: string | null) => {
    const accs = data.accounts;
    let parent: Account | null = null;
    let level = 1;
    if (parentId) {
      parent = accs.find(a => a.id === parentId) || null;
      level = (parent ? parent.level : 0) + 1;
    }
    // کد بعدی در سطح جاری — الگوی کدینگ استاندارد: گروه ۱ رقمی، کل ۲ رقمی، معین ۴ رقمی، تفصیلی ۶ رقمی، تفصیلی دوگانه ۸ رقمی
    const prefix = parent ? parent.code : '';
    const width = level === 1 ? 1 : 2;
    const siblings = accs.filter(a => a.parentId === parentId);
    let next = 1;
    if (siblings.length) {
      next = Math.max(...siblings.map(s => {
        const tail = s.code.slice(prefix.length);
        const v = parseInt(tail, 10);
        return isNaN(v) ? 0 : v;
      })) + 1;
    }
    const code = prefix + String(next).padStart(width, '0');
    setEditParent(parentId);
    setEditAcc({ id: '', code, title: '', level, parentId, kind: level >= 4 ? 'both' : 'both', group: parent ? parent.group : 'asset', isLeaf: level >= maxLevel });
    setForm({ code, title: '', kind: 'both', group: parent ? parent.group : 'asset' });
  };

  const saveAcc = () => {
    if (!form.title.trim()) { showToast('عنوان حساب الزامی است', 'bad'); return; }
    if (editAcc?.id) {
      setData({ accounts: data.accounts.map(a => a.id === editAcc.id ? { ...a, title: form.title.trim(), kind: form.kind as Account['kind'] } : a) });
      showToast('حساب ویرایش شد');
    } else {
      const level = editParent ? (data.accounts.find(a => a.id === editParent)?.level || 0) + 1 : 1;
      const acc: Account = {
        id: uid(),
        code: form.code,
        title: form.title.trim(),
        level,
        parentId: editParent,
        kind: form.kind as Account['kind'],
        group: (data.accounts.find(a => a.id === editParent)?.group || form.group) as Account['group'],
        isLeaf: level >= maxLevel,
      };
      setData({ accounts: [...data.accounts, acc] });
      if (editParent) setOpenNodes(s => new Set([...s, editParent]));
      showToast('حساب جدید ثبت شد — کد: ' + form.code);
    }
    setEditAcc(null);
  };

  const delAcc = (a: Account) => {
    const children = data.accounts.filter(x => x.parentId === a.id);
    if (children.length) { showToast('ابتدا حساب‌های زیرمجموعه را حذف کنید', 'bad'); return; }
    if (usedInSanad(a.id)) { showToast('این حساب در اسناد استفاده شده و قابل حذف نیست', 'bad'); return; }
    if (!window.confirm(`حساب «${a.title}» حذف شود؟`)) return;
    setData({ accounts: data.accounts.filter(x => x.id !== a.id) });
    showToast('حساب حذف شد');
  };

  // ساخت ردیف‌های درختی
  const rows = useMemo(() => {
    const sorted = [...data.accounts].sort((a, b) => a.code.localeCompare(b.code));
    const byParent = new Map<string | null, Account[]>();
    for (const a of sorted) {
      const arr = byParent.get(a.parentId) || [];
      arr.push(a);
      byParent.set(a.parentId, arr);
    }
    const out: { a: Account; depth: number }[] = [];
    const walk = (pid: string | null, depth: number) => {
      for (const a of byParent.get(pid) || []) {
        out.push({ a, depth });
        if (openNodes.has(a.id)) walk(a.id, depth + 1);
      }
    };
    walk(null, 0);
    if (q.trim()) {
      const s = q.trim();
      return sorted.filter(a => a.title.includes(s) || a.code.startsWith(s)).map(a => ({ a, depth: a.level - 1 }));
    }
    return out;
  }, [data.accounts, openNodes, q]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel
        icon="tree"
        title="کدینگ حساب‌ها (ساختار ۴ سطحی گروه/کل/معین/تفصیلی)"
        actions={
          <div className="toolbar">
            <div style={{ position: 'relative' }}>
              <input className="input" style={{ width: 190, paddingInline: 32 }} placeholder="جستجو کد یا عنوان..." value={q} onChange={e => setQ(e.target.value)} />
              <span style={{ position: 'absolute', top: 8, right: 10, opacity: .6 }}><Icon name="search" size={14} /></span>
            </div>
            <MetalButton icon="plus" variant="gold" onClick={() => startNew(null)}>گروه جدید</MetalButton>
          </div>
        }
      >
        {!settings.eightLevel && (
          <div className="hint-box">
            ساختار فعال: <b>۴ سطح</b>. برای فعال‌سازی <b>حسابداری ۸ سطحی</b> (لایه تفصیلی دوگانه — ویژگی سطح «قدرتمند» به تنظیمات بروید.
          </div>
        )}
        {settings.eightLevel && (
          <div className="hint-box">حسابداری <b>۸ سطحی</b> فعال است: زیر هر تفصیلی می‌توانید «تفصیلی دوگانه» (کد ۸ رقمی) ثبت کنید.</div>
        )}
        <div className="scroll-y" style={{ maxHeight: '52vh' }}>
          <table className="table">
            <thead>
              <tr><th style={{ width: 110 }}>کد</th><th>عنوان</th><th style={{ width: 100 }}>سطح</th><th style={{ width: 90 }}>ماهیت</th><th style={{ width: 130 }}>عملیات</th></tr>
            </thead>
            <tbody>
              {rows.map(({ a, depth }) => {
                const children = data.accounts.filter(x => x.parentId === a.id);
                const isOpen = openNodes.has(a.id);
                return (
                  <tr key={a.id}>
                    <td className="mono">{faNumOpt(a.code)}</td>
                    <td>
                      <div className="tree-row" style={{ paddingRight: depth * 22 }}>
                        {children.length > 0 && !q ? (
                          <button className="metal-btn metal-icon" style={{ width: 22, height: 22, borderRadius: 6 }} onClick={() => setOpenNodes(s => { const n = new Set(s); n.has(a.id) ? n.delete(a.id) : n.add(a.id); return n; })}>
                            <Icon name={isOpen ? 'minus' : 'plus'} size={11} />
                          </button>
                        ) : <span style={{ width: 22, display: 'inline-block' }}>{a.isLeaf ? '•' : ''}</span>}
                        <span style={depth === 0 ? { fontWeight: 800 } : {}}>{a.title}</span>
                      </div>
                    </td>
                    <td><span className="lvl-chip">{LEVEL_LABEL[a.level] || a.level}</span></td>
                    <td className="muted">{GROUP_LABEL[a.group]}</td>
                    <td>
                      <div className="toolbar" style={{ gap: 5 }}>
                        {a.level < maxLevel && <MetalButton size="icon" icon="plus" title="زیرمجموعه" onClick={() => startNew(a.id)} />}
                        <MetalButton size="icon" icon="edit" title="ویرایش عنوان" onClick={() => { setEditAcc(a); setForm({ code: a.code, title: a.title, kind: a.kind, group: a.group }); }} />
                        <MetalButton size="icon" icon="trash" variant="danger" title="حذف" onClick={() => delAcc(a)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {editAcc && (
        <Modal title={editAcc.id ? 'ویرایش حساب' : 'ثبت حساب جدید'} onClose={() => setEditAcc(null)}>
          <div className="grid-2">
            <Field label="کد حساب (خودکار)">
              <TextInput className="input mono" value={faNumOpt(form.code)} disabled style={{ background: 'rgba(255,255,255,.04)' }} />
            </Field>
            <Field label="عنوان حساب">
              <TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="مثال: بانک سپه — جاری ۳" />
            </Field>
            <Field label="ماهیت گردش">
              <Select value={form.kind} onChange={v => setForm({ ...form, kind: v })}
                options={[{ value: 'debtor', label: 'بدهکار' }, { value: 'creditor', label: 'بستانکار' }, { value: 'both', label: 'دو طرفه' }]} />
            </Field>
            <Field label="سطح">
              <TextInput disabled value={LEVEL_LABEL[editAcc.level] || ''} />
            </Field>
          </div>
          <div className="toolbar" style={{ marginTop: 14, justifyContent: 'flex-start' }}>
            <MetalButton icon="save" variant="gold" onClick={saveAcc}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setEditAcc(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
