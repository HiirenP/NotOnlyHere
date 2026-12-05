import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';
import { AuthPageShell } from '@/components/auth/AuthPageShell';

function isDemoLoginEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.PHASE0_DEV_AUTH === 'true';
}

export default function LoginPage() {
  const demoLoginEnabled = isDemoLoginEnabled();

  return (
    <AuthPageShell>
      <Suspense fallback={<div className="font-ui text-sm text-[#676a79]">Loading...</div>}>
        <LoginForm demoLoginEnabled={demoLoginEnabled} />
      </Suspense>
    </AuthPageShell>
  );
}
