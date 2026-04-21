import { Skeleton } from '@/components/ui/skeleton';

export function MessageSkeleton() {
  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-center gap-3'>
        <Skeleton className='h-9 w-9 rounded-full' />
        <div className='flex flex-col gap-1'>
          <Skeleton className='h-4 w-24' />
          <Skeleton className='h-3 w-16' />
        </div>
      </div>
      <div className='pl-12 space-y-3'>
        <Skeleton className='h-4 w-3/4' />
        <div className='grid grid-cols-2 gap-3'>
          <Skeleton className='h-40 w-full rounded-3xl' />
          <Skeleton className='h-40 w-full rounded-3xl' />
          <Skeleton className='h-40 w-full rounded-3xl' />
          <Skeleton className='h-40 w-full rounded-3xl' />
        </div>
      </div>
    </div>
  );
}
