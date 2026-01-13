import { AuthProvider } from '@/contexts/AuthContext';
import { FirebaseClientProvider } from '@/firebase';
import { Toaster } from "@/components/ui/toaster";
import React from 'react';

export function Providers({ children }: { children: React.ReactNode }) {
    return (
        <FirebaseClientProvider>
            <AuthProvider>
                {children}
                <Toaster />
            </AuthProvider>
        </FirebaseClientProvider>
    );
}
