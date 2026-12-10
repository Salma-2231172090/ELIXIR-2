import { Card, CardContent } from '@/components/ui/card';
import { useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { useLanguage } from '../lib/i18n-context';

export default function NotFound() {
  const { direction, t } = useLanguage();
  useEffect(() => {
    document.title = `${t('الصفحة غير موجودة (404)')} | ELIXIR`;
  }, [t]);
  return (
    <div dir={direction} className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">
              {t('الصفحة غير موجودة (404)')}
            </h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            {t('تعذّر العثور على الصفحة المطلوبة.')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
