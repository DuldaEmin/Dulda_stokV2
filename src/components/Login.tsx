'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { LogIn } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface Props {
    onMessage: (msg: string) => void;
}

export function Login({ onMessage }: Props) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(username, password);
      onMessage('Giriş başarılı!');
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/wrong-password') {
          setError('Hatalı şifre. Lütfen tekrar deneyin.');
      } else if (err.code === 'auth/invalid-credential') {
          setError('Hatalı kullanıcı adı veya şifre.');
      } else {
          setError('Giriş sırasında bir hata oluştu.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100 dark:bg-gray-900">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Giriş Yap</CardTitle>
          <CardDescription>Stok yönetimi paneline erişmek için giriş yapın.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Kullanıcı Adı</Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="admin"
                autoComplete="username"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                'Giriş Yapılıyor...'
              ) : (
                <>
                  <LogIn className="mr-2 h-4 w-4" /> Giriş Yap
                </>
              )}
            </Button>
             <div className="text-center text-sm text-muted-foreground pt-4">
                <p>Kullanıcı adı: `admin`</p>
                <p>Varsayılan Şifre: `password`</p>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
