import type { Metadata } from "next";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/lib/auth-context";
import { TrackProvider } from "@/lib/track-context";

export const metadata: Metadata = {
    title: "Image Contest",
    description: "文生图竞赛平台",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="zh-CN">
            <body className={cn("font-sans")}>
                <AuthProvider>
                    <TrackProvider>
                        {children}
                    </TrackProvider>
                </AuthProvider>
            </body>
        </html>
    );
}
