'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { Loader2, Mail, User, Lock, Shield } from 'lucide-react';

type Step = 'email' | 'verify' | 'password';

export default function RegisterPage() {
    const { login } = useAuth();
    const [step, setStep] = useState<Step>('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [username, setUsername] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [countdown, setCountdown] = useState(0);

    useEffect(() => {
        document.body.classList.add('page-enter');
        return () => {
            document.body.classList.remove('page-enter');
        };
    }, []);

    useEffect(() => {
        if (countdown > 0) {
            const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [countdown]);

    const handleSendCode = async () => {
        if (!email) {
            setError('请输入邮箱地址');
            return;
        }
        setError('');
        setLoading(true);
        try {
            await api.auth.sendCode(email);
            setStep('verify');
            setCountdown(60);
        } catch (err) {
            setError(err instanceof Error ? err.message : '发送验证码失败');
        } finally {
            setLoading(false);
        }
    };

    const handleVerify = async () => {
        if (!code || code.length !== 6) {
            setError('请输入6位验证码');
            return;
        }
        setError('');
        setStep('password');
    };

    const handleRegister = async () => {
        if (!password) {
            setError('请输入密码');
            return;
        }
        if (password.length < 8) {
            setError('密码长度至少8位');
            return;
        }
        if (password !== confirmPassword) {
            setError('两次输入的密码不一致');
            return;
        }
        if (!username || username.length < 3) {
            setError('用户名至少3个字符');
            return;
        }
        setError('');
        setLoading(true);
        try {
            const result = await api.auth.register({
                email,
                code,
                password,
                username,
            });
            login(result.user);
            document.body.classList.add('page-exit');
            await new Promise(resolve => setTimeout(resolve, 200));
            window.location.href = '/contest';
        } catch (err) {
            setError(err instanceof Error ? err.message : '注册失败');
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1 text-center">
                    <div className="flex justify-center mb-4">
                        <div className="p-3 bg-[#1e293b] rounded-full">
                            <Shield className="h-8 w-8 text-white" />
                        </div>
                    </div>
                    <CardTitle className="text-2xl font-bold">注册账号</CardTitle>
                    <CardDescription className="text-center">
                        只支持 QQ 邮箱（@qq.com）和教育邮箱（@*.edu.cn / @*.edu）
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {error && (
                        <div className="p-3 text-sm text-red-500 bg-red-50 rounded-lg">
                            {error}
                        </div>
                    )}

                    {step === 'email' && (
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="email">邮箱地址</Label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        id="email"
                                        type="email"
                                        placeholder="your@email.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="pl-10"
                                    />
                                </div>
                            </div>
                            <Button
                                className="w-full bg-[#1e293b] hover:bg-[#334155]"
                                onClick={handleSendCode}
                                disabled={loading}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        发送中...
                                    </>
                                ) : (
                                    '发送验证码'
                                )}
                            </Button>
                        </div>
                    )}

                    {step === 'verify' && (
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="code">验证码</Label>
                                <div className="flex gap-2">
                                    <Input
                                        id="code"
                                        type="text"
                                        placeholder="请输入6位验证码"
                                        value={code}
                                        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                        maxLength={6}
                                        className="flex-1"
                                    />
                                    <Button
                                        variant="outline"
                                        onClick={handleSendCode}
                                        disabled={loading || countdown > 0}
                                        className="w-28"
                                    >
                                        {countdown > 0 ? `${countdown}s` : '重新获取'}
                                    </Button>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    验证码已发送至 {email}
                                </p>
                            </div>
                            <Button
                                className="w-full bg-[#1e293b] hover:bg-[#334155]"
                                onClick={handleVerify}
                                disabled={loading || code.length !== 6}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        验证中...
                                    </>
                                ) : (
                                    '下一步'
                                )}
                            </Button>
                        </div>
                    )}

                    {step === 'password' && (
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="username">用户名</Label>
                                <div className="relative">
                                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        id="username"
                                        type="text"
                                        placeholder="3-20位字母、数字或下划线"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        className="pl-10"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="password">密码</Label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        id="password"
                                        type="password"
                                        placeholder="8-32位密码"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="pl-10"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="confirmPassword">确认密码</Label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        id="confirmPassword"
                                        type="password"
                                        placeholder="再次输入密码"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="pl-10"
                                    />
                                </div>
                            </div>
                            <Button
                                className="w-full bg-[#1e293b] hover:bg-[#334155]"
                                onClick={handleRegister}
                                disabled={loading}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        注册中...
                                    </>
                                ) : (
                                    '完成注册'
                                )}
                            </Button>
                        </div>
                    )}
                </CardContent>
                <CardFooter className="flex justify-center">
                    <p className="text-sm text-muted-foreground">
                        已有账号？{' '}
                        <Link href="/login" className="text-[#1e293b] hover:underline font-medium">
                            立即登录
                        </Link>
                    </p>
                </CardFooter>
            </Card>
        </div>
    );
}