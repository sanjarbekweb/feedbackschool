import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';
import { buttonClass } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-surface-2 text-muted">
        <SearchX className="h-8 w-8" />
      </span>
      <h1 className="mt-6 text-[2rem] font-bold">Sahifa topilmadi</h1>
      <p className="mt-2 max-w-md text-lg text-muted">Bu sahifa mavjud emas yoki boshqa manzilga ko‘chirilgan.</p>
      <Link href="/dashboard" className={`${buttonClass('primary', 'lg')} mt-8`}>
        <ArrowLeft className="h-5 w-5" />
        Bosh sahifaga qaytish
      </Link>
    </div>
  );
}
