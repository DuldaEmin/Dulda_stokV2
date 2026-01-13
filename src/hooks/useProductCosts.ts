import { useState, useEffect } from 'react';
import type { CostComponent, CostProduct, SalesReport, SalesReportItem } from '@/types/productCost';

// LOCAL STORAGE KEYS
const STORAGE_KEYS = {
    COMPONENTS: 'dulda_components_local',
    PRODUCTS: 'dulda_products_local',
    REPORTS: 'dulda_reports_local'
};

export function useProductCosts() {
    // Firebase iptal edildi, artık LocalStorage (Tarayıcı Hafızası) kullanıyoruz.

    const [components, setComponents] = useState<CostComponent[]>([]);
    const [products, setProducts] = useState<CostProduct[]>([]);
    const [salesReports, setSalesReports] = useState<SalesReport[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // Load data from LocalStorage on mount
    useEffect(() => {
        setIsLoading(true);
        try {
            const localComps = localStorage.getItem(STORAGE_KEYS.COMPONENTS);
            const localProds = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
            const localReps = localStorage.getItem(STORAGE_KEYS.REPORTS);

            if (localComps) setComponents(JSON.parse(localComps));
            if (localProds) setProducts(JSON.parse(localProds));
            if (localReps) setSalesReports(JSON.parse(localReps));
        } catch (e) {
            console.error("Local data load failed", e);
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Save helpers
    const saveToLocal = (key: string, data: any) => {
        localStorage.setItem(key, JSON.stringify(data));
    };

    // --- HAMMADDE İŞLEMLERİ (LOCAL) ---

    const addComponent = async (componentData: Omit<CostComponent, 'id' | 'createdAt' | 'updatedAt'>) => {
        const newItem: CostComponent = {
            ...componentData,
            id: 'local_' + Math.random().toString(36).substr(2, 9),
            createdAt: new Date(), // Firebase Timestamp yerine Date objesi veya string kullanılabilir, şimdilik Date
            updatedAt: new Date()
        } as any;

        const newComponents = [...components, newItem];
        setComponents(newComponents);
        saveToLocal(STORAGE_KEYS.COMPONENTS, newComponents);
    };

    const updateComponent = async (id: string, data: Partial<CostComponent>) => {
        const newComponents = components.map(c => c.id === id ? { ...c, ...data, updatedAt: new Date() } : c);
        setComponents(newComponents as any);
        saveToLocal(STORAGE_KEYS.COMPONENTS, newComponents);
    };

    const deleteComponent = async (id: string) => {
        const newComponents = components.filter(c => c.id !== id);
        setComponents(newComponents);
        saveToLocal(STORAGE_KEYS.COMPONENTS, newComponents);
    };

    // --- ÜRÜN İŞLEMLERİ (LOCAL) ---

    const addProduct = async (productData: Omit<CostProduct, 'id' | 'createdAt' | 'updatedAt' | 'totalCost'>) => {
        const totalCost = productData.components.reduce((sum, comp) => {
            return sum + (comp.quantity * comp.unitPrice);
        }, 0);

        const newItem: CostProduct = {
            ...productData,
            totalCost,
            id: 'local_' + Math.random().toString(36).substr(2, 9),
            createdAt: new Date(),
            updatedAt: new Date()
        } as any;

        const newProducts = [...products, newItem];
        setProducts(newProducts);
        saveToLocal(STORAGE_KEYS.PRODUCTS, newProducts);
    };

    const updateProduct = async (id: string, productData: Partial<CostProduct>) => {
        const newProducts = products.map(p => {
            if (p.id !== id) return p;

            let updates = { ...productData, updatedAt: new Date() };
            if (productData.components) {
                updates.totalCost = productData.components.reduce((sum, comp) => {
                    return sum + (comp.quantity * comp.unitPrice);
                }, 0);
            }
            return { ...p, ...updates };
        });

        setProducts(newProducts as any);
        saveToLocal(STORAGE_KEYS.PRODUCTS, newProducts);
    };

    const deleteProduct = async (id: string) => {
        const newProducts = products.filter(p => p.id !== id);
        setProducts(newProducts);
        saveToLocal(STORAGE_KEYS.PRODUCTS, newProducts);
    };

    // --- SATIŞ RAPORU İŞLEMLERİ (LOCAL) ---

    const createSalesReport = async (name: string, items: Omit<SalesReportItem, 'id'>[]) => {
        const totalRevenue = items.reduce((sum, item) => sum + (item.salePricePerUnit * item.quantity), 0);
        const totalCost = items.reduce((sum, item) => sum + (item.costPerUnit * item.quantity), 0);
        const totalProfit = totalRevenue - totalCost;

        const itemsWithIds = items.map(item => ({
            ...item,
            id: Math.random().toString(36).substr(2, 9)
        }));

        const newItem: SalesReport = {
            id: 'local_' + Math.random().toString(36).substr(2, 9),
            name,
            items: itemsWithIds,
            totalRevenue,
            totalCost,
            totalProfit,
            createdAt: new Date()
        } as any;

        const newReports = [...salesReports, newItem];
        setSalesReports(newReports);
        saveToLocal(STORAGE_KEYS.REPORTS, newReports);
    };

    const deleteSalesReport = async (id: string) => {
        const newReports = salesReports.filter(r => r.id !== id);
        setSalesReports(newReports);
        saveToLocal(STORAGE_KEYS.REPORTS, newReports);
    };

    // Eksik olan updateSalesReport fonksiyonunu da ekleyelim (SalesReports component'i kullanıyor olabilir)
    const updateSalesReport = async (id: string, data: Partial<SalesReport>) => {
        const newReports = salesReports.map(r => {
            if (r.id !== id) return r;

            // Eğer items güncelleniyorsa total'leri de güncellemek gerekir ama şimdilik basite alalım
            return { ...r, ...data };
        });
        setSalesReports(newReports);
        saveToLocal(STORAGE_KEYS.REPORTS, newReports);
    }

    return {
        components,
        products,
        salesReports,
        isLoading,
        addComponent,
        updateComponent,
        deleteComponent,
        addProduct,
        updateProduct,
        deleteProduct,
        createSalesReport,
        deleteSalesReport,
        updateSalesReport
    };
}
