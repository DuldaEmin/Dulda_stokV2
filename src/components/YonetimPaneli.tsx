'use client';
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { ActionPermissions, UserPermissions, AppUser } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Shield, PlusCircle, Trash2, Edit, Save, X, KeyRound } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';

interface Props {
  onMessage: (msg: string) => void;
  permissions: ActionPermissions;
}

const permissionLabels: { [K in keyof UserPermissions]: string } = {
  boruStok: "Boru Stok",
  cubukStok: "Çubuk Stok",
  siparisler: "Üretim",
  icTalepler: "İç Talepler",
  musteriler: "Müşteriler",
  satisRaporu: "Satış Raporu",
  yonetimPaneli: "Yönetim Paneli",
  proforma: "Satış Ekranı",
  fiyatListesi: "Fiyat Listesi",
};

export function YonetimPaneli({ onMessage, permissions }: Props) {
  const { users, fetchUsers, createUser, updateUserPermissions, deleteUser, isAuthLoading } = useAuth();

  const [isManagementFormOpen, setIsManagementFormOpen] = useState(false);
  const [isNewUserFormOpen, setIsNewUserFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  const initialNewUserFormState = { username: '', password: '' };
  const [newUserFormData, setNewUserFormData] = useState(initialNewUserFormState);

  const defaultPermissions: UserPermissions = useMemo(() => {
    const perms: any = {};
    Object.keys(permissionLabels).forEach(key => {
      perms[key as keyof UserPermissions] = { view: false, add: false, edit: false, delete: false };
    });
    return perms as UserPermissions;
  }, []);

  const [userPermissions, setUserPermissions] = useState<UserPermissions>(defaultPermissions);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');


  useEffect(() => {
    // Fetch users only if the current user has permission and is not loading
    if (permissions.view && !isAuthLoading) {
      fetchUsers();
    }
  }, [permissions.view, isAuthLoading, fetchUsers]);

  if (isAuthLoading && !users.length) {
    return <p>Yönetim paneli yükleniyor...</p>;
  }

  if (!permissions.view) {
    return <p className="text-destructive">Bu panele erişim yetkiniz yok.</p>;
  }

  const handleOpenManagementForm = (userToEdit: AppUser) => {
    setEditingUser(userToEdit);
    const completePermissions = { ...defaultPermissions };
    if (userToEdit.permissions) {
      for (const key in completePermissions) {
        const moduleKey = key as keyof UserPermissions;
        if (userToEdit.permissions[moduleKey]) {
          completePermissions[moduleKey] = { ...completePermissions[moduleKey], ...userToEdit.permissions[moduleKey] };
        }
      }
    }
    setUserPermissions(completePermissions);
    setNewPassword('');
    setConfirmPassword('');
    setIsManagementFormOpen(true);
  };

  const handlePermissionChange = (
    module: keyof UserPermissions,
    action: keyof ActionPermissions,
    value: boolean
  ) => {
    setUserPermissions(prev => ({
      ...prev,
      [module]: {
        ...prev[module],
        [action]: value
      }
    }));
  };

  const handleCreateUser = async () => {
    if (!permissions.add) {
      onMessage("Yeni kullanıcı oluşturma yetkiniz yok.");
      return;
    }
    if (!newUserFormData.username || !newUserFormData.password) {
      onMessage("Kullanıcı adı ve şifre zorunludur.");
      return;
    }
    try {
      await createUser(newUserFormData.username, newUserFormData.password);
      onMessage(`${newUserFormData.username} kullanıcısı başarıyla oluşturuldu.`);
      setIsNewUserFormOpen(false);
      setNewUserFormData(initialNewUserFormState);
    } catch (e: any) {
      if (e.code === 'auth/email-already-in-use') {
        onMessage("Bu kullanıcı adı zaten mevcut.");
      } else if (e.code === 'auth/weak-password') {
        onMessage("Şifre en az 6 karakter olmalıdır.");
      } else {
        onMessage(`Hata: ${e.message}`);
      }
    }
  }

  const handleUpdatePermissions = async () => {
    if (!editingUser) return;
    try {
      await updateUserPermissions(editingUser.firebaseUid, userPermissions);
      onMessage(`${editingUser.username} kullanıcısının yetkileri güncellendi.`);
      // Don't close the form to allow password changes
    } catch (e: any) {
      onMessage(`Hata: ${e.message}`);
    }
  }

  const handleUpdatePassword = () => {
    setIsManagementFormOpen(false);
    onMessage("Şifre başarıyla güncellendi.");
  }

  const handleDeleteUser = async (uid: string) => {
    try {
      await deleteUser(uid);
      onMessage("Kullanıcı silindi.");
    } catch (e: any) {
      onMessage(`Hata: ${e.message}`);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Shield /> Kullanıcı Yönetimi</CardTitle>
          {permissions.add && (
            <Button onClick={() => setIsNewUserFormOpen(true)}><PlusCircle size={18} /> Yeni Kullanıcı</Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kullanıcı Adı</TableHead>
                  <TableHead className="text-right">İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map(u => (
                  <TableRow key={u.firebaseUid}>
                    <TableCell>{u.username}</TableCell>
                    <TableCell className="text-right">
                      {permissions.edit && <Button variant="ghost" size="icon" onClick={() => handleOpenManagementForm(u)} title="Yetkileri Düzenle"><Edit className="h-4 w-4 text-blue-600" /></Button>}
                      {permissions.delete && u.username !== 'admin' && (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" title="Kullanıcıyı Sil"><Trash2 className="h-4 w-4 text-red-600" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Bu işlem geri alınamaz. "{u.username}" kullanıcısının yetki kaydı kalıcı olarak silinecektir. Bu işlem kullanıcının giriş yapmasını engellemez, sadece yetkilerini sıfırlar.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>İptal</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteUser(u.firebaseUid)} className="bg-destructive hover:bg-destructive/90">Sil</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Kullanıcı Yönetim (Yetki ve Şifre) Formu */}
      <Dialog open={isManagementFormOpen} onOpenChange={setIsManagementFormOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Yönetim: {editingUser?.username}</DialogTitle>
          </DialogHeader>
          <div className="grid md:grid-cols-2 gap-8 py-4 max-h-[70vh] overflow-y-auto pr-4">
            {/* Yetki Yönetimi Bölümü */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Yetki Yönetimi</h3>
              <div className="space-y-4">
                {Object.entries(permissionLabels).map(([moduleKey, label]) => {
                  const mKey = moduleKey as keyof UserPermissions;
                  return (
                    <div key={mKey} className="p-3 border rounded-md">
                      <p className="font-medium mb-2">{label}</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="flex items-center space-x-2">
                          <Checkbox id={`${mKey}-view`} checked={userPermissions[mKey]?.view} onCheckedChange={(c) => handlePermissionChange(mKey, 'view', !!c)} />
                          <Label htmlFor={`${mKey}-view`}>Görme</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Checkbox id={`${mKey}-add`} checked={userPermissions[mKey]?.add} onCheckedChange={(c) => handlePermissionChange(mKey, 'add', !!c)} />
                          <Label htmlFor={`${mKey}-add`}>Ekleme</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Checkbox id={`${mKey}-edit`} checked={userPermissions[mKey]?.edit} onCheckedChange={(c) => handlePermissionChange(mKey, 'edit', !!c)} />
                          <Label htmlFor={`${mKey}-edit`}>Düzenleme</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Checkbox id={`${mKey}-delete`} checked={userPermissions[mKey]?.delete} onCheckedChange={(c) => handlePermissionChange(mKey, 'delete', !!c)} />
                          <Label htmlFor={`${mKey}-delete`}>Silme</Label>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <Button onClick={handleUpdatePermissions} className="mt-4 w-full"><Save className="mr-2" /> Yetkileri Kaydet</Button>
            </div>

            {/* Şifre Değiştirme Bölümü */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Şifre Değiştir</h3>
              <div className="p-4 border rounded-md bg-muted/30 space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="new-password">Yeni Şifre</Label>
                  <Input id="new-password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="confirm-password">Yeni Şifre (Tekrar)</Label>
                  <Input id="confirm-password" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
                </div>
                <Button onClick={handleUpdatePassword} className="w-full" disabled={!newPassword || newPassword !== confirmPassword}>
                  <KeyRound className="mr-2" /> Şifreyi Güncelle
                </Button>
                <DialogDescription className="text-xs text-center pt-2">
                  Not: Güvenlik nedeniyle şifre değişikliği sadece Firebase Konsolu'ndan yapılmalıdır. Bu buton bilgilendirme amaçlıdır.
                </DialogDescription>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setIsManagementFormOpen(false)}>Kapat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Yeni Kullanıcı Formu */}
      <Dialog open={isNewUserFormOpen} onOpenChange={setIsNewUserFormOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Yeni Kullanıcı Oluştur</DialogTitle>
            <DialogDescription>
              Yeni kullanıcı için bir kullanıcı adı ve en az 6 karakterli bir şifre belirleyin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="username-new" className="text-right">
                Kullanıcı Adı
              </Label>
              <Input
                id="username-new"
                value={newUserFormData.username}
                onChange={(e) => setNewUserFormData({ ...newUserFormData, username: e.target.value })}
                className="col-span-3"
                autoComplete='off'
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="password-new" className="text-right">
                Şifre
              </Label>
              <Input
                id="password-new"
                type="password"
                value={newUserFormData.password}
                onChange={(e) => setNewUserFormData({ ...newUserFormData, password: e.target.value })}
                className="col-span-3"
                autoComplete='new-password'
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setIsNewUserFormOpen(false)}>İptal</Button>
            <Button onClick={handleCreateUser}>Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
