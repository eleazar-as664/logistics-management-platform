'use client';

import { DeliveriesBoard } from '@/components/deliveries-board';
import { LoginForm } from '@/components/login-form';
import { useSession } from '@/components/session-provider';

export default function HomePage() {
  const { session } = useSession();

  return (
    <main className="container stack">
      <h1>Logistics Management Platform</h1>
      {session ? <DeliveriesBoard /> : <LoginForm />}
    </main>
  );
}
