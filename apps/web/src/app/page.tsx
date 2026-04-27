'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/contest');
  }, [router]);

  return (
    <div className='flex h-screen items-center justify-center bg-[#f8fafc]'>
      <div className='text-center'>
        <div className='h-8 w-8 animate-spin rounded-full border-4 border-[#e2e8f0] border-t-[#f59e0b] mx-auto mb-4'></div>
        <p className='text-[#64748b]'>跳转到创作页面...</p>
      </div>
    </div>
  );
}