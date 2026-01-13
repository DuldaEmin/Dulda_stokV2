'use client';

import { useEffect, useMemo, useState } from 'react';
import { Box, Package, Factory, BarChart3, TrendingUp, ShoppingBag, Component as ComponentIcon, DollarSign } from "lucide-react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';

// Placeholder imports until we implement/adapt these views
import { ComponentManager as ComponentsView } from "./ComponentManager";
import { ProductBuilder as ProductsView } from "./ProductBuilder";
import { SalesReports as ReportsView } from "./SalesReports";

import { useProductCosts } from '@/hooks/useProductCosts';

export function DashboardClient({ onMessage }: { onMessage: (msg: string) => void }) {
    const { components, products, salesReports: reports, isLoading: isLoadingData } = useProductCosts();
    const [activeTab, setActiveTab] = useState("dashboard");

    const dashboardStats = useMemo(() => {
        const safeReports = reports || [];
        const safeProducts = products || [];
        const safeComponents = components || [];

        // Calculate total revenue and profit from ALL report items
        const allItems = safeReports.flatMap(r => r.items);
        const totalRevenue = allItems.reduce((sum, item) => sum + item.salePricePerUnit * item.quantity, 0);
        const totalCost = allItems.reduce((sum, item) => sum + item.costPerUnit * item.quantity, 0);
        const totalProfit = totalRevenue - totalCost;

        const productProfits = new Map<string, { Kâr: number, Ciro: number }>();
        allItems.forEach(item => {
            const profit = (item.salePricePerUnit - item.costPerUnit) * item.quantity;
            const revenue = item.salePricePerUnit * item.quantity;
            const current = productProfits.get(item.productName) || { Kâr: 0, Ciro: 0 };
            current.Kâr += profit;
            current.Ciro += revenue;
            productProfits.set(item.productName, current);
        });

        const top5ProfitableProducts = Array.from(productProfits.entries())
            .sort((a, b) => b[1].Kâr - a[1].Kâr)
            .slice(0, 5)
            .map(([name, { Kâr, Ciro }]) => ({ name, Kâr, Ciro }));

        return {
            totalRevenue,
            totalProfit,
            productCount: safeProducts.length,
            componentCount: safeComponents.length,
            top5ProfitableProducts,
        };
    }, [reports, products, components]);

    if (isLoadingData) {
        return (
            <div className="space-y-6">
                <div className="grid w-full grid-cols-2 md:grid-cols-4 gap-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <Skeleton className="h-28" />
                    <Skeleton className="h-28" />
                    <Skeleton className="h-28" />
                    <Skeleton className="h-28" />
                </div>
                <Skeleton className="h-96" />
            </div>
        )
    }

    return (
        <div className="space-y-6 p-4 md:p-8 pt-6">
            {/* Layout spacing added */}
            <div className="flex items-center justify-between space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Ürün Maliyet Takip</h2>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 md:w-auto h-auto print:hidden bg-muted/50 p-1">
                    <TabsTrigger value="dashboard" className="text-base data-[state=active]:bg-background data-[state=active]:shadow-sm"><Factory className="mr-2 h-4 w-4" />Ana Sayfa</TabsTrigger>
                    <TabsTrigger value="components" className="text-base data-[state=active]:bg-background data-[state=active]:shadow-sm"><Package className="mr-2 h-4 w-4" />Bileşenler</TabsTrigger>
                    <TabsTrigger value="products" className="text-base data-[state=active]:bg-background data-[state=active]:shadow-sm"><Box className="mr-2 h-4 w-4" />Ürünler</TabsTrigger>
                    <TabsTrigger value="reports" className="text-base data-[state=active]:bg-background data-[state=active]:shadow-sm"><BarChart3 className="mr-2 h-4 w-4" />Raporlar</TabsTrigger>
                </TabsList>

                <TabsContent value="dashboard" className="mt-6 space-y-4">
                    <div className="space-y-6">
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">Toplam Ciro</CardTitle>
                                    <TrendingUp className="h-4 w-4 text-muted-foreground" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">{dashboardStats.totalRevenue.toFixed(2)} USD</div>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">Toplam Kâr</CardTitle>
                                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                                </CardHeader>
                                <CardContent>
                                    <div className={`text-2xl font-bold ${dashboardStats.totalProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                        {dashboardStats.totalProfit.toFixed(2)} USD
                                    </div>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">Tanımlı Ürün</CardTitle>
                                    <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">{dashboardStats.productCount}</div>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium">Tanımlı Bileşen</CardTitle>
                                    <ComponentIcon className="h-4 w-4 text-muted-foreground" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">{dashboardStats.componentCount}</div>
                                </CardContent>
                            </Card>
                        </div>
                        <div className="grid gap-4">
                            <Card>
                                <CardHeader>
                                    <CardTitle>En Kârlı 5 Ürün</CardTitle>
                                    <CardDescription>Raporlardaki satış verilerine göre en çok kâr getiren ürünler.</CardDescription>
                                </CardHeader>
                                <CardContent className="h-[350px]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={dashboardStats.top5ProfitableProducts} layout="vertical" margin={{ right: 30, left: 100 }}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis type="number" />
                                            <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 12 }} />
                                            <Tooltip
                                                cursor={{ fill: 'hsl(var(--muted))' }}
                                                contentStyle={{ backgroundColor: 'hsl(var(--background))' }}
                                            />
                                            <Legend />
                                            <Bar dataKey="Kâr" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} />
                                            <Bar dataKey="Ciro" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="components" className="mt-6">
                    <ComponentsView onMessage={onMessage} />
                </TabsContent>

                <TabsContent value="products" className="mt-6">
                    <ProductsView onMessage={onMessage} />
                </TabsContent>

                <TabsContent value="reports" className="mt-6">
                    <ReportsView onMessage={onMessage} />
                </TabsContent>
            </Tabs>
        </div>
    );
}
