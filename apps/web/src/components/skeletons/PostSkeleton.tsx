import { Skeleton } from '@/components/ui/skeleton';

export function PostSkeleton() {
  return (
    <div className='bg-white rounded-xl border border-[#e2e8f0] p-5 shadow-sm'>
      <div className='flex items-start gap-4'>
        <Skeleton className='w-12 h-12 rounded-full flex-shrink-0' />

        <div className='flex-1 min-w-0 space-y-3'>
          <div className='flex items-center gap-2'>
            <Skeleton className='h-5 w-20 rounded' />
          </div>

          <Skeleton className='h-5 w-3/4' />

          <div className='flex items-center gap-2'>
            <Skeleton className='h-3 w-20' />
            <Skeleton className='h-3 w-2' />
            <Skeleton className='h-3 w-16' />
          </div>

          <Skeleton className='h-20 w-full rounded-xl' />

          <div className='flex items-center gap-4 pt-2'>
            <Skeleton className='h-4 w-12' />
            <Skeleton className='h-4 w-12' />
            <Skeleton className='h-4 w-12' />
          </div>
        </div>
      </div>
    </div>
  );
}
