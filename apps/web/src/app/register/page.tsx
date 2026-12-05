import { Suspense } from 'react';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { AuthPageShell } from '@/components/auth/AuthPageShell';

export default function RegisterPage() {
  return (
    <AuthPageShell>
      <Suspense fallback={<div className="font-ui text-sm text-[#676a79]">Loading...</div>}>
        <RegisterForm />
      </Suspense>
    </AuthPageShell>
  );
}
