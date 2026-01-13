'use client';
import { useEffect } from 'react';

export function MessageBox({ message, onClose }: { message: string, onClose: () => void }) {
    useEffect(() => {
        if (message) {
            const timer = setTimeout(() => {
                onClose();
            }, 3000); // 3 saniye

            return () => clearTimeout(timer);
        }
    }, [message, onClose]);

    if (!message) return null;
    return (
        <div className="fixed top-5 right-5 bg-green-600 text-white p-4 rounded-lg shadow-xl z-50 animate-in fade-in-0 slide-in-from-top-5">
            <p>{message}</p>
            <button onClick={onClose} className="absolute top-1 right-2 text-white opacity-70 hover:opacity-100">&times;</button>
        </div>
    );
}
