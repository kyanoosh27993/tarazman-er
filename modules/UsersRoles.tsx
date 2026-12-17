'use client';

/* کاربران و نقش‌ها — افزونه ROLES — مدل مرجع
   مدل پرمیشن: codename = action.model (docs/15 §5-2, §9)
   action: get/create/update/delete/define/lock/verify/convert (+ پسوند Own)
   model: شناسه ماژول یا * (همه‌چیز)
   نسخه Own فقط رکوردهای ساخته‌شده توسط خود کاربر را پوشش می‌دهد */

import React, { useState } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import { Role, User, uid, hasPerm, verifyPassword, hashPassword } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, Select, Badge, Modal } from '@/components/ui';

/** ماژول‌های قابل اعمال پرمیشن */
const PERM_MODELS = [
  { value: 'sanad', label: 'اسناد حسابداری' },
  { value: 'invoice', label: 'فاکتورها' },
  { value: 'proforma', label: 'پیش‌فاکتورها' },
  { value: 'treasury', label: 'دریافت/پرداخت' },
  { value: 'checks', label: 'چک‌ها' },
  { value: 'petty', label: 'تنخواه' },
  { value: 'items', label: 'کالا و خدمات' },
  { value: 'partners', label: 'طرف حساب‌ها' },
  { value: 'payroll', label: 'حقوق و دستمزد' },
  { value: 'moadian', label: 'سامانه مودیان' },
  { value: 'reports', label: 'گزارش‌ها' },
  { value: 'settings', label: 'تنظیمات' },
  { value: 'users', label: 'کاربران و نقش‌ها' },
];
const PERM_ACTIONS = [
  { value: 'get', label: 'مشاهده' },
  { value: 'create', label: 'ایجاد' },
  { value: 'update', label: 'ویرایش' },
  { value: 'delete', label: 'حذف' },
  { value: 'define', label: 'قطعی کردن' },
  { value: 'lock', label: 'قفل کردن' },
  { value: 'verify', label: 'نهایی کردن' },
  { value: 'convert', label: 'تبدیل' },
];

export default function UsersRoles() {
  const { data, setData, showToast, settings, setSetting, audit } = useStore();
  const me = currentPerms({ settings, data });
  const isAdmin = me.perms.includes('*.*') || hasPerm(me.perms, 'update', 'users');
  const [roleModal, setRoleModal] = useState<Role | null>(null);
  const [userModal, setUserModal] = useState<{ id: string; username: string; fullName: string; roleId: string; active: boolean; passwordHash?: string } | null>(null);
  const [newPerm, setNewPerm] = useState({ action: 'get', model: 'sanad', own: false });

  const roleById = (id: string) => data.roles.find(r => r.id === id);

  const saveRole = () => {
    if (!roleModal) return;
    /* موج ۱ (رفع T-R12-03): ویرایش نقش فقط با پرمیشن مدیریت کاربران — بستن مسیر ارتقای خودمجاز */
    if (!isAdmin) { showToast('پرمیشن ویرایش نقش را ندارید', 'bad'); return; }
    if (!roleModal.title.trim()) { showToast('عنوان نقش الزامی است', 'bad'); return; }
    if (data.roles.some(r => r.id === roleModal.id)) {
      setData({ roles: data.roles.map(r => (r.id === roleModal.id ? roleModal : r)) });
      audit('edit', 'role', roleModal.id, `ویرایش نقش «${roleModal.title}» — ${roleModal.perms.length} پرمیشن`);
      showToast('نقش ویرایش شد');
    } else {
      setData({ roles: [...data.roles, roleModal] });
      audit('create', 'role', roleModal.id, `ایجاد نقش «${roleModal.title}» — ${roleModal.perms.length} پرمیشن`);
      showToast('نقش جدید ثبت شد');
    }
    setRoleModal(null);
  };

  const [userPass, setUserPass] = useState('');
  const [userPassModal, setUserPassModal] = useState(false);

  const saveUser = async () => {
    if (!userModal) return;
    if (!userModal.username.trim() || !userModal.fullName.trim()) { showToast('نام کاربری و نام کامل الزامی است', 'bad'); return; }
    if (!userModal.roleId) { showToast('انتخاب نقش الزامی است', 'bad'); return; }
    let passwordHash = userModal.passwordHash;
    if (userPassModal) {
      if (userPass.length < 6) { showToast('رمز باید حداقل ۶ نویسه باشد', 'bad'); return; }
      passwordHash = await hashPassword(userPass);
    }
    /* ممیزی v7.1.0 (A-09): گارد آخرین مدیر فعال — غیرفعال‌سازی/حذف آخرین مدیرِ فعال ممنوع */
    const isAdminRole = (rid: string) => (data.roles.find(r => r.id === rid)?.perms || []).includes('*.*');
    const activeAdmins = () => data.users.filter(u => u.active && isAdminRole(u.roleId));
    if (data.users.some(u => u.id === userModal.id)) {
      const editing = data.users.find(x => x.id === userModal.id);
      const wasSelfAdmin = !!editing && isAdminRole(editing.roleId) && editing.active;
      if (wasSelfAdmin && (!userModal.active || !isAdminRole(userModal.roleId)) && activeAdmins().length <= 1) {
        showToast('آخرین مدیر فعال نمی‌تواند غیرفعال یا از نقش مدیر خارج شود', 'bad'); return;
      }
      setData({ users: data.users.map(u => (u.id === userModal.id ? { ...userModal, passwordHash } : u)) });
      audit('edit', 'user', userModal.id, `ویرایش کاربر «${userModal.username}»` + (userPassModal ? ' + تغییر رمز' : '') + (userModal.active ? '' : ' — غیرفعال شد'));
      showToast('کاربر ویرایش شد' + (userPassModal ? ' — رمز جدید ثبت شد' : ''));
    } else {
      setData({ users: [...data.users, { ...userModal, passwordHash: passwordHash || '' } as User] });
      audit('create', 'user', userModal.id, `ایجاد کاربر «${userModal.username}» با نقش ${roleById(userModal.roleId)?.title || '?'}`);
      showToast('کاربر جدید ثبت شد — رمز اولیه: ' + (userPassModal ? 'ثبت شد' : 'در ورود اولیه تعیین می‌شود'));
    }
    setUserModal(null); setUserPassModal(false); setUserPass('');
  };

  /* موج ۱ (DEC-01 — رفع T-R11-02/T-R12-01): «ورود با این کاربر» بدون رمز دیگر ممکن نیست —
     هویت = انتخاب + اثبات. کاربر بدون رمز (داده‌های قبل) باید ابتدا از قفل/مدیر رمز بگیرد. */
  const [switchTarget, setSwitchTarget] = useState<{ id: string; pass: string } | null>(null);
  const [switchErr, setSwitchErr] = useState('');

  const switchTo = async (userId: string, pass?: string) => {
    const u = data.users.find(x => x.id === userId);
    if (!u?.active) { showToast('کاربر غیرفعال — ورود مجاز نیست', 'bad'); return; }
    if (!u.passwordHash) { showToast('این کاربر رمز ندارد — ابتدا در ویرایش کاربر رمز ثبت کنید', 'bad'); return; }
    const ok = pass ? await verifyPassword(pass, u.passwordHash) : false;
    if (!ok) { showToast('رمز نادرست است — تغییر کاربر انجام نشد', 'bad'); return; }
    setSetting({ currentUserId: userId });
    showToast('ورود با رمز موفق — پرمیشن‌های نقش جدید اعمال شد');
  };

  const togglePerm = (role: Role, perm: string) => {
    const has = role.perms.includes(perm);
    const next = has ? role.perms.filter(p => p !== perm) : [...role.perms, perm];
    setRoleModal({ ...role, perms: next });
  };

  const delRole = (r: Role) => {
    if (!isAdmin) { showToast('پرمیشن حذف نقش را ندارید', 'bad'); return; } // v7.1.0 — همان گارِ ذخیره
    if (r.perms.includes('*.*') && data.users.some(u => u.roleId === r.id && u.active)) { showToast('نقش مدیر دارای کاربر فعال است — ابتدا کاربران را تغییر دهید', 'bad'); return; }
    if (data.users.some(u => u.roleId === r.id)) { showToast('ابتدا کاربران این نقش را تغییر دهید', 'bad'); return; }
    if (!window.confirm(`نقش «${r.title}» حذف شود؟`)) return;
    setData({ roles: data.roles.filter(x => x.id !== r.id) });
    audit('delete', 'role', r.id, `حذف نقش «${r.title}»`);
    showToast('نقش حذف شد');
  };

  const delUser = (u: User) => {
    if (u.id === settings.currentUserId) { showToast('نمی‌توانید کاربر فعال را حذف کنید', 'bad'); return; }
    /* v7.1.0 (A-09): حذف آخرین مدیر فعال ممنوع — سیستم بدون مدیرِ قابل‌ورود نمی‌ماند */
    const isAdminRole = (rid: string) => (data.roles.find(r => r.id === rid)?.perms || []).includes('*.*');
    if (u.active && isAdminRole(u.roleId) && data.users.filter(x => x.active && isAdminRole(x.roleId) && x.id !== u.id).length === 0) {
      showToast('آخرین مدیر فعال قابل حذف نیست — ابتدا مدیر دیگری بسازید', 'bad'); return;
    }
    if (!window.confirm(`کاربر «${u.fullName}» حذف شود؟`)) return;
    setData({ users: data.users.filter(x => x.id !== u.id) });
    audit('delete', 'user', u.id, `حذف کاربر «${u.username}»`);
    showToast('کاربر حذف شد');
  };

  if (!isAdmin && !data.users.length) {
    return <Panel icon="users" title="کاربران و نقش‌ها"><div className="muted">کاربری تعریف نشده است.</div></Panel>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!isAdmin && (
        <div className="hint-box">شما پرمیشن مدیریت کاربران را ندارید؛ فهرست فقط‌خواندنی است.</div>
      )}

      <Panel icon="users" title="کاربران"
        actions={
          isAdmin ? (
            <MetalButton icon="plus" variant="gold" onClick={() => setUserModal({ id: '', username: '', fullName: '', roleId: data.roles[0]?.id || '', active: true })}>کاربر جدید</MetalButton>
          ) : undefined
        }
      >
        <table className="table">
          <thead>
            <tr><th>نام کامل</th><th>نام کاربری</th><th>نقش</th><th>وضعیت</th><th style={{ width: 200 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {data.users.map(u => {
              const r = roleById(u.roleId);
              const active = settings.currentUserId === u.id;
              return (
                <tr key={u.id} style={active ? { boxShadow: 'inset 2px 0 0 var(--accent)' } : {}}>
                  <td>{u.fullName} {active && <Badge kind="ok">فعال</Badge>}</td>
                  <td className="mono">{u.username}</td>
                  <td><Badge kind="info">{r?.title || '؟'}</Badge></td>
                  <td>{u.active ? <Badge kind="ok">فعال</Badge> : <Badge kind="dim">غیرفعال</Badge>}</td>
                  <td>
                    <div className="toolbar" style={{ gap: 5 }}>
                      {!active && <MetalButton size="sm" title="ورود نیازمند رمز همان کاربر است (موج ۱)" onClick={() => setSwitchTarget({ id: u.id, pass: '' })}>ورود با این کاربر</MetalButton>}
                      {isAdmin && <MetalButton size="icon" icon="edit" title="ویرایش کاربر (شامل ثبت/تغییر رمز)" onClick={() => { setUserModal({ ...u }); setUserPassModal(true); setUserPass(''); }} />}
                      {isAdmin && <MetalButton size="icon" icon="trash" variant="danger" onClick={() => delUser(u)} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="hint-box">موج ۱ — حفاظت پایه: ورود با هر کاربر نیازمند رمز همان کاربر است؛ کاربر ناموجود/غیرفعال هیچ دسترسی ندارد (رفع T-R10-01/T-R12-01). رمز با هش PBKDF2 ذخیره می‌شود. این مدل قفل محلی است (رأی D2) — ادعای امنیت مطلق نمی‌شود.</div>
      </Panel>

      <Panel icon="lock" title="نقش‌ها و پرمیشن‌ها"
        actions={
          isAdmin ? (
            <MetalButton icon="plus" variant="gold" onClick={() => setRoleModal({ id: '', title: '', perms: ['get.*'] })}>نقش جدید</MetalButton>
          ) : undefined
        }
      >
        <table className="table">
          <thead>
            <tr><th>نقش</th><th>تعداد پرمیشن</th><th>پرمیشن‌ها</th><th style={{ width: 90 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {data.roles.map(r => (
              <tr key={r.id}>
                <td>{r.title}{me.perms.join('.') === r.perms.join('.') && ' — (نقش شما)'}</td>
                <td className="mono">{faNum(r.perms.length)}</td>
                <td className="mono" style={{ fontSize: 11, opacity: .8 }}>{r.perms.includes('*.*') ? '*.* (همه‌چیز)' : r.perms.join(' ، ')}</td>
                <td>
                  <div className="toolbar" style={{ gap: 5 }}>
                    <MetalButton size="icon" icon="edit" title={isAdmin ? 'ویرایش نقش' : 'بدون پرمیشن ویرایش نقش'} disabled={!isAdmin} onClick={() => isAdmin && setRoleModal({ ...r })} />
                    {isAdmin && <MetalButton size="icon" icon="trash" variant="danger" onClick={() => delRole(r)} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {switchTarget && (
        <Modal title={`ورود با کاربر: ${data.users.find(u => u.id === switchTarget.id)?.fullName || ''}`} onClose={() => { setSwitchTarget(null); setSwitchErr(''); }}>
          <div className="form-row">
            <Field label="رمز این کاربر"><input className="input" type="password" value={switchTarget.pass} onChange={e => setSwitchTarget({ ...switchTarget, pass: e.target.value })} /></Field>
          </div>
          {switchErr && <div className="hint-box" style={{ color: 'var(--danger)' }}>{switchErr}</div>}
          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="unlock" variant="gold" onClick={async () => {
              const ok = await verifyPassword(switchTarget.pass, data.users.find(u => u.id === switchTarget.id)?.passwordHash);
              if (!ok) { setSwitchErr('رمز نادرست است'); return; }
              await switchTo(switchTarget.id, switchTarget.pass);
              setSwitchTarget(null); setSwitchErr('');
            }}>ورود</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => { setSwitchTarget(null); setSwitchErr(''); }}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {roleModal && (
        <Modal title={roleModal.id ? `ویرایش نقش: ${roleModal.title}` : 'نقش جدید'} onClose={() => setRoleModal(null)} wide>
          <div className="form-row">
            <Field label="عنوان نقش"><TextInput value={roleModal.title} onChange={e => setRoleModal({ ...roleModal, title: e.target.value })} /></Field>
            <Field label="پرمیشن سریع">
              <div className="toolbar" style={{ gap: 6 }}>
                <MetalButton size="sm" variant="gold" onClick={() => setRoleModal({ ...roleModal, perms: ['*.*'] })}>مدیر کامل</MetalButton>
                <MetalButton size="sm" variant="silver" onClick={() => setRoleModal({ ...roleModal, perms: ['get.*'] })}>فقط مشاهده</MetalButton>
              </div>
            </Field>
          </div>

          <div className="form-row" style={{ marginTop: 10 }}>
            <Field label="افزودن پرمیشن">
              <div className="toolbar" style={{ gap: 6 }}>
                <Select value={newPerm.action} onChange={v => setNewPerm({ ...newPerm, action: v })} options={PERM_ACTIONS} />
                <Select value={newPerm.model} onChange={v => setNewPerm({ ...newPerm, model: v })} options={PERM_MODELS} />
                <button className={`switch${newPerm.own ? ' on' : ''}`} onClick={() => setNewPerm({ ...newPerm, own: !newPerm.own })} title="فقط رکوردهای خودش (Own)" />
                <span className="muted">Own</span>
                <MetalButton size="sm" icon="plus" onClick={() => {
                  const cn = `${newPerm.action}${newPerm.own ? 'Own' : ''}.${newPerm.model}`;
                  if (!roleModal.perms.includes(cn)) setRoleModal({ ...roleModal, perms: [...roleModal.perms, cn] });
                }}>افزودن</MetalButton>
              </div>
            </Field>
          </div>

          <div className="chip-wrap" style={{ marginTop: 10 }}>
            {roleModal.perms.map(p => (
              <button key={p} className="perm-chip" onClick={() => togglePerm(roleModal, p)} title="حذف با کلیک">
                {p} ✕
              </button>
            ))}
            {!roleModal.perms.length && <span className="muted">پرمیشنی انتخاب نشده — نقش بدون دسترسی است</span>}
          </div>

          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={saveRole}>ذخیره نقش</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setRoleModal(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {userModal && (
        <Modal title={userModal.id ? 'ویرایش کاربر' : 'کاربر جدید'} onClose={() => { setUserModal(null); setUserPassModal(false); setUserPass(''); }}>
          <div className="grid-2">
            <Field label="نام کامل"><TextInput value={userModal.fullName} onChange={e => setUserModal({ ...userModal, fullName: e.target.value })} /></Field>
            <Field label="نام کاربری"><TextInput value={userModal.username} onChange={e => setUserModal({ ...userModal, username: e.target.value })} /></Field>
            {userPassModal && (
              <div style={{ gridColumn: 'span 2' }}>
                <Field label="رمز جدید کاربر (حداقل ۶ نویسه — با هش PBKDF2 ذخیره می‌شود)"><input className="input" type="password" value={userPass} onChange={e => setUserPass(e.target.value)} /></Field>
              </div>
            )}
            <Field label="نقش">
              <Select value={userModal.roleId} onChange={v => setUserModal({ ...userModal, roleId: v })}
                options={data.roles.map(r => ({ value: r.id, label: r.title }))} />
            </Field>
            <Field label="وضعیت">
              <button className={`switch${userModal.active ? ' on' : ''}`} onClick={() => setUserModal({ ...userModal, active: !userModal.active })} />
            </Field>
          </div>
          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={saveUser}>ذخیره کاربر</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setUserModal(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
