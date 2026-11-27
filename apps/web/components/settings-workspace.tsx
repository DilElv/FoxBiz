'use client';

import { useEffect, useState } from 'react';
import { Button, Card, Input, TableShell } from '@foxbiz/ui';
import { api } from '../lib/api';
import { AppShell } from './app-shell';
import { useSession } from './session-provider';
import { Notice, PageTitle, Pager, PermissionDenied, ResourcePanel, Row, selectClass, text } from './workspace-ui';
import { statusField } from './catalog-workspace';

export function SettingsWorkspace() { return <AppShell><Settings/></AppShell>; }
function Settings() {
  const { can, user } = useSession();
  const tabs = [{ id: 'organization', label: 'Bisnis & outlet', permission: 'organization.read' }, { id: 'users', label: 'Pengguna', permission: 'users.read' }, { id: 'roles', label: 'Role & izin', permission: 'roles.read' }, { id: 'audit', label: 'Audit aktivitas', permission: 'audit.read' }].filter((tab) => can(tab.permission));
  const [active, setActive] = useState(tabs[0]?.id ?? 'account');
  const tabButtons = <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Bagian pengaturan">{tabs.map((tab) => <Button key={tab.id} variant={active === tab.id ? 'primary' : 'secondary'} onClick={() => setActive(tab.id)} aria-pressed={active === tab.id}>{tab.label}</Button>)}<Button variant={active === 'account' ? 'primary' : 'secondary'} onClick={() => setActive('account')} aria-pressed={active === 'account'}>Akun saya</Button></div>;
  return <><PageTitle title="Pengaturan" description="Kelola identitas bisnis, outlet, dan akses tim Anda."/>{tabButtons}{active === 'account' ? <ChangePassword/> : !tabs.length ? <PermissionDenied/> : active !== 'organization' && !user.allOutlets ? <Notice>Akses pengaturan ini membutuhkan cakupan seluruh outlet.</Notice> : active === 'organization' ? <Organization/> : active === 'users' ? <Users/> : active === 'roles' ? <Roles/> : <Audit/>}</>;
}
function Organization() {
  const { can, user, refreshOutlets } = useSession();
  const [profile, setProfile] = useState<Row | null>(null), [error, setError] = useState(''), [success, setSuccess] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api<Row>('organization').then(setProfile).catch((err) => setError(err.message)); }, []);
  return <div className="space-y-6">
    <Notice>Satu akun owner dapat mengelola banyak outlet. Setiap outlet memiliki kode unik di dalam bisnis ini. Tambahkan karyawan dan atur outlet absensinya melalui HRIS.</Notice>
    <Card className="p-4 sm:p-6"><h2 className="mb-4 text-lg font-semibold">Profil bisnis</h2>{error && <Notice error>{error}</Notice>}{success && <Notice>{success}</Notice>}{profile ? <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(''); const form = new FormData(event.currentTarget); try { await api('organization', { method: 'PATCH', body: { name: form.get('name'), address: form.get('address'), timezone: form.get('timezone') } }); setSuccess('Profil bisnis berhasil disimpan.'); } catch (err) { setError((err as Error).message); } finally { setBusy(false); } }}>
      <label className="text-sm font-medium">Nama bisnis<Input name="name" defaultValue={text(profile.name)} required minLength={2} maxLength={120} disabled={!can('organization.write') || !user.allOutlets} className="mt-2"/></label><label className="text-sm font-medium">Kode bisnis<Input value={text(profile.slug)} readOnly className="mt-2"/></label><label className="text-sm font-medium">Alamat<Input name="address" defaultValue={text(profile.address)} maxLength={500} disabled={!can('organization.write') || !user.allOutlets} className="mt-2"/></label><label className="text-sm font-medium">Zona waktu<select name="timezone" defaultValue={text(profile.timezone)} disabled={!can('organization.write') || !user.allOutlets} className={`${selectClass} mt-2`}>{['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC'].map((zone) => <option key={zone}>{zone}</option>)}</select></label><p className="self-center text-sm text-fox-secondary">Mata uang: IDR (Rupiah)</p>{can('organization.write') && user.allOutlets && <Button disabled={busy} type="submit">{busy ? 'Menyimpan...' : 'Simpan profil'}</Button>}
    </form> : !error && <Notice>Memuat profil...</Notice>}</Card>
    <ResourcePanel title="Outlet" endpoint="outlets" writable={can('organization.write') && user.allOutlets} defaults={{ status: 'active', address: '' }} fields={[{ key: 'name', label: 'Nama outlet', required: true }, { key: 'code', label: 'Kode outlet', required: true, pattern: '[A-Z0-9_\\-]{1,30}', help: 'Kode outlet harus berbeda dalam bisnis yang sama, contoh: PUSAT atau CABANG-02.' }, { key: 'address', label: 'Alamat' }, statusField]} columns={[{ label: 'Outlet', render: (row) => text(row.name) }, { label: 'Kode outlet', render: (row) => text(row.code) }, { label: 'Alamat', render: (row) => text(row.address) }, { label: 'Status', render: (row) => row.status === 'active' ? 'Aktif' : 'Nonaktif' }]} onSaved={() => { void refreshOutlets().then(() => setSuccess('Outlet disimpan. Pilihan outlet sudah diperbarui.')).catch((err) => setError(`Outlet tersimpan, tetapi pilihan outlet belum diperbarui: ${(err as Error).message}`)); }}/>
  </div>;
}
function Users() {
  const { can } = useSession();
  const [roles, setRoles] = useState<Row[]>([]), [outlets, setOutlets] = useState<Row[]>([]), [error, setError] = useState('');
  useEffect(() => { Promise.all([api<Row[]>('roles'), api<Row[]>('outlets')]).then(([roleData, outletData]) => { setRoles(roleData); setOutlets(outletData); }).catch((err) => setError(err.message)); }, []);
  return <>{error && <Notice error>{error}</Notice>}<ResourcePanel title="Pengguna" endpoint="users" writable={can('users.write') && can('roles.read') && can('organization.read')} paginated defaults={{ status: 'active', allOutlets: false, outletIds: [] }} fields={[{ key: 'name', label: 'Nama', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'password', label: 'Password', type: 'password', help: 'Minimal 12 karakter, maksimum 72 byte. Kosongkan saat mengubah untuk mempertahankan password.' }, { key: 'roleId', label: 'Role', required: true, options: roles.map((row) => ({ value: row.id, label: text(row.name) })) }, { key: 'allOutlets', label: 'Akses seluruh outlet', type: 'checkbox' }, { key: 'outletIds', label: 'Outlet yang diizinkan', type: 'multiselect', options: outlets.filter((row) => row.status === 'active').map((row) => ({ value: row.id, label: text(row.name) })), help: 'Pilih minimal satu jika akses seluruh outlet dimatikan.' }, statusField]} transform={(values) => ({ ...values, password: values.password || undefined, outletIds: values.allOutlets ? [] : values.outletIds })} columns={[{ label: 'Nama', render: (row) => <><b>{text(row.name)}</b><span className="block break-all text-xs text-fox-secondary">{text(row.email)}</span></> }, { label: 'Role', render: (row) => text((row.role as Row | null)?.name) }, { label: 'Cakupan', render: (row) => row.allOutlets ? 'Seluruh outlet' : `${(row.outlets as unknown[]).length} outlet` }, { label: 'Status', render: (row) => row.status === 'active' ? 'Aktif' : 'Nonaktif' }]}/></>;
}
function Roles() {
  const { can } = useSession();
  const [permissions, setPermissions] = useState<string[]>([]), [error, setError] = useState('');
  useEffect(() => { api<string[]>('permissions').then(setPermissions).catch((err) => setError(err.message)); }, []);
  return <>{error && <Notice error>{error}</Notice>}<Notice>Business Owner memiliki seluruh izin dan dilindungi. Role lainnya dapat diatur sesuai tanggung jawab tim.</Notice><ResourcePanel title="Role" endpoint="roles" writable={can('roles.write')} defaults={{ permissions: [] }} fields={[{ key: 'name', label: 'Nama role', required: true }, { key: 'permissions', label: 'Izin akses', type: 'multiselect', options: permissions.map((permission) => ({ value: permission, label: permission })) }]} columns={[{ label: 'Role', render: (row) => text(row.name) }, { label: 'Izin', render: (row) => (row.permissions as string[]).length + ' izin' }, { label: 'Kode', render: (row) => text(row.code) }]}/></>;
}
function Audit() {
  const [rows, setRows] = useState<Row[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0), [error, setError] = useState('');
  useEffect(() => { api<{ items: Row[]; total: number }>(`audit-logs?page=${page}`).then((data) => { setRows(data.items); setTotal(data.total); }).catch((err) => setError(err.message)); }, [page]);
  return <Card className="p-4 sm:p-6"><h2 className="mb-4 text-lg font-semibold">Audit aktivitas</h2>{error && <Notice error>{error}</Notice>}<TableShell caption="Audit aktivitas bisnis" columns={['Waktu', 'Aktivitas', 'Objek', 'Pengguna']}>{rows.map((row) => <tr key={row.id}><td className="px-4 py-3">{new Date(text(row.createdAt)).toLocaleString('id-ID')}</td><td className="px-4 py-3">{text(row.action)}</td><td className="px-4 py-3">{text(row.entityType)}</td><td className="max-w-52 break-all px-4 py-3 text-xs">{text(row.actorUserId)}</td></tr>)}</TableShell>{!rows.length && !error && <Notice>Belum ada aktivitas tercatat.</Notice>}<Pager page={page} total={total} setPage={setPage}/></Card>;
}


function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(''); setSuccess('');
    if (newPassword !== confirm) { setError('Konfirmasi password baru belum sama.'); return; }
    if (new TextEncoder().encode(newPassword).length > 72) { setError('Password maksimum 72 byte.'); return; }
    setBusy(true);
    try {
      await api('auth/password', { method: 'POST', body: { currentPassword, newPassword } });
      setSuccess('Password berhasil diganti. Session lain sudah dicabut; Anda tetap masuk di perangkat ini.');
      setCurrentPassword(''); setNewPassword(''); setConfirm('');
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <Card className="max-w-xl p-4 sm:p-6"><h2 className="mb-2 text-lg font-semibold">Akun saya</h2>
    <p className="mb-4 text-sm text-fox-secondary">Ganti password akun Anda. Password baru minimal 12 karakter, maksimum 72 byte. Session lain akan dicabut.</p>
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <Notice error>{error}</Notice>}{success && <Notice>{success}</Notice>}
      <label className="block text-sm font-medium">Password saat ini<Input type="password" name="currentPassword" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="mt-2"/></label>
      <label className="block text-sm font-medium">Password baru<Input type="password" name="newPassword" autoComplete="new-password" required minLength={12} maxLength={72} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-2"/></label>
      <label className="block text-sm font-medium">Konfirmasi password baru<Input type="password" name="confirm" autoComplete="new-password" required minLength={12} maxLength={72} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-2"/></label>
      <Button type="submit" disabled={busy}>{busy ? 'Menyimpan...' : 'Ganti password'}</Button>
    </form></Card>;
}
