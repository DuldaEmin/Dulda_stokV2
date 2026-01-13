
'use client';
import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  User as FirebaseUser,
  updatePassword,
} from 'firebase/auth';
import { doc, getDoc, setDoc, collection, getDocs, deleteDoc, updateDoc } from 'firebase/firestore';
import { useFirebase, errorEmitter, FirestorePermissionError } from '@/firebase';

export interface ActionPermissions {
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
}

export interface UserPermissions {
  boruStok: ActionPermissions;
  cubukStok: ActionPermissions;
  siparisler: ActionPermissions;
  icTalepler: ActionPermissions;
  musteriler: ActionPermissions;
  satisRaporu: ActionPermissions;
  yonetimPaneli: ActionPermissions;
  proforma: ActionPermissions;
  fiyatListesi: ActionPermissions;
}

export type AppUser = {
  firebaseUid: string;
  username: string;
  permissions: UserPermissions;
};

type AuthContextType = {
  isAuthenticated: boolean;
  user: AppUser | null;
  users: AppUser[];
  isAuthLoading: boolean;
  login: (username: string, pass: string) => Promise<void>;
  logout: () => void;
  fetchUsers: () => Promise<void>;
  createUser: (username: string, pass: string) => Promise<void>;
  updateUserPermissions: (uid: string, permissions: UserPermissions) => Promise<void>;
  deleteUser: (uid: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const defaultPermissions: UserPermissions = {
    boruStok: { view: true, add: true, edit: true, delete: true },
    cubukStok: { view: true, add: true, edit: true, delete: true },
    siparisler: { view: true, add: true, edit: true, delete: true },
    icTalepler: { view: true, add: true, edit: true, delete: true },
    musteriler: { view: true, add: true, edit: true, delete: true },
    satisRaporu: { view: true, add: true, edit: true, delete: true },
    yonetimPaneli: { view: true, add: true, edit: true, delete: true },
    proforma: { view: true, add: true, edit: true, delete: true },
    fiyatListesi: { view: true, add: true, edit: true, delete: true },
};

const defaultUserPermissions: UserPermissions = {
    boruStok: { view: true, add: false, edit: false, delete: false },
    cubukStok: { view: true, add: false, edit: false, delete: false },
    siparisler: { view: true, add: true, edit: false, delete: false },
    icTalepler: { view: true, add: true, edit: false, delete: false },
    musteriler: { view: false, add: false, edit: false, delete: false },
    satisRaporu: { view: false, add: false, edit: false, delete: false },
    yonetimPaneli: { view: false, add: false, edit: false, delete: false },
    proforma: { view: true, add: true, edit: false, delete: false },
    fiyatListesi: { view: true, add: false, edit: false, delete: false },
};


export function AuthProvider({ children }: { children: ReactNode }) {
  const { auth, firestore } = useFirebase();
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const fetchUserPermissions = useCallback(async (firebaseUser: FirebaseUser): Promise<AppUser> => {
    if (!firestore) throw new Error("Firestore not initialized");
    
    const userDocRef = doc(firestore, 'users', firebaseUser.uid);
    const userDoc = await getDoc(userDocRef);

    if (userDoc.exists()) {
        const userData = userDoc.data();
        return {
            firebaseUid: firebaseUser.uid,
            username: userData.username,
            permissions: userData.permissions,
        };
    }

    const username = firebaseUser.email?.split('@')[0] || 'yeni-kullanici';

    if (username === 'admin') {
       await setDoc(userDocRef, {
           username: 'admin',
           permissions: defaultPermissions,
       });
        return {
            firebaseUid: firebaseUser.uid,
            username: 'admin',
            permissions: defaultPermissions
        };
    }
    
    await setDoc(userDocRef, {
        username: username,
        permissions: defaultUserPermissions,
    });
     return {
        firebaseUid: firebaseUser.uid,
        username: username,
        permissions: defaultUserPermissions,
    };

  }, [firestore]);


  useEffect(() => {
    if (!auth) {
      setIsAuthLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const appUser = await fetchUserPermissions(firebaseUser);
          setCurrentUser(appUser);
        } catch (error) {
          console.error("Yetki alınamadı, çıkış yapılıyor.", error);
          if(auth) {
             await signOut(auth);
          }
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, [auth, fetchUserPermissions]);


  const login = async (username: string, pass: string) => {
    if (!auth || !firestore) {
      throw new Error("Kimlik doğrulama servisi hazır değil.");
    }
    
    const email = `${username.toLowerCase()}@sirket.app`;
    await signInWithEmailAndPassword(auth, email, pass);
  };


  const logout = async () => {
    if (auth) {
      await signOut(auth);
      setCurrentUser(null);
      setUsers([]);
    }
  };
  
  const fetchUsers = useCallback(async () => {
    if (!firestore || !currentUser?.permissions.yonetimPaneli.view) {
        setUsers([]);
        return;
    }
     const usersCollectionRef = collection(firestore, 'users');
    try {
        const querySnapshot = await getDocs(usersCollectionRef);
        const userList = querySnapshot.docs.map(doc => ({
            firebaseUid: doc.id,
            ...doc.data()
        })) as AppUser[];
        setUsers(userList);
    } catch (e) {
        const permissionError = new FirestorePermissionError({
            path: usersCollectionRef.path,
            operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
    }
  }, [firestore, currentUser]);

  const createUser = async (username: string, pass: string) => {
    if (!auth || !firestore) {
        throw new Error("Kimlik doğrulama servisi hazır değil.");
    }
    if (!currentUser?.permissions.yonetimPaneli.add) {
        throw new Error("Yeni kullanıcı oluşturma yetkiniz yok.");
    }

    const adminUid = currentUser.firebaseUid; // Save admin UID
    const adminPermissions = currentUser.permissions; // Save admin permissions
    const adminUsername = currentUser.username;
    
    const email = `${username.toLowerCase()}@sirket.app`;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
        // At this point, `onAuthStateChanged` will fire. The current user is now the new user.
        // The admin is logged out. This is expected Firebase behavior with the client SDK.
        const newUserUid = userCredential.user.uid;

        // Now, as the newly created user is technically logged in, we can create their permission doc.
        await setDoc(doc(firestore, 'users', newUserUid), {
            username: username,
            permissions: defaultUserPermissions,
        });

        // The user has been created in Auth and their Firestore doc is ready.
        // The app will now redirect to login because the admin was signed out.
        // This is the correct, secure flow. The admin can log back in and see the new user.

    } catch (error) {
        // If user creation fails, we might need to log the admin back in if they were logged out.
        // However, createUserWithEmailAndPassword logs out the current user only on success.
        // So we just re-throw the error to be handled by the UI.
        console.error("Error creating user:", error);
        throw error;
    }
  };

  const updateUserPermissions = async (uid: string, permissions: UserPermissions) => {
     if (!firestore || !currentUser?.permissions.yonetimPaneli.edit) {
        throw new Error("Yetki güncelleme yetkiniz yok.");
    }
    const userDocRef = doc(firestore, 'users', uid);
    await updateDoc(userDocRef, { permissions });
    await fetchUsers(); // Refresh user list after updating
  };
  
  const deleteUser = async (uid: string) => {
    if (!firestore || !currentUser?.permissions.yonetimPaneli.delete) {
        throw new Error("Kullanıcı silme yetkiniz yok.");
    }
    // This only deletes the Firestore document, not the Firebase Auth user.
    // Deleting the auth user requires the Admin SDK.
    const userDocRef = doc(firestore, 'users', uid);
    await deleteDoc(userDocRef);
    await fetchUsers();
  };

  const value: AuthContextType = {
    isAuthenticated: !!currentUser,
    user: currentUser,
    users,
    isAuthLoading,
    login,
    logout,
    fetchUsers,
    createUser,
    updateUserPermissions,
    deleteUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

    